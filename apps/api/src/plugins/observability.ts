import { Elysia } from "elysia";
import { AppError, getErrorMessage } from "../common/errors/app-error.js";
import { logger } from "../common/logging/logger.js";
import { isProductionEnv } from "../config/env.js";

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

interface RequestMeta {
  startTime: number;
  requestId: string;
}

const requestMetaMap = new WeakMap<Request, RequestMeta>();

function resolveRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id")?.trim();
  if (incoming && SAFE_REQUEST_ID_RE.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

function getOrCreateMeta(request: Request): RequestMeta {
  let meta = requestMetaMap.get(request);
  if (!meta) {
    meta = {
      startTime: performance.now(),
      requestId: resolveRequestId(request),
    };
    requestMetaMap.set(request, meta);
  }
  return meta;
}

function resolveStatusCode(
  responseValue: unknown,
  setStatus: number | string | undefined,
): number {
  if (responseValue instanceof Response) {
    return responseValue.status;
  }
  if (typeof setStatus === "number") {
    return setStatus;
  }
  return 200;
}

function errorJsonResponse(
  httpStatus: number,
  body: Record<string, unknown>,
  requestId: string,
): Response {
  return Response.json(body, {
    status: httpStatus,
    headers: { "x-request-id": requestId },
  });
}

/**
 * Global SaaS observability & centralized error-handling plugin.
 * Propagates X-Request-Id, emits structured HTTP access logs, and normalizes
 * AppError / Elysia errors into consistent JSON envelopes without leaking
 * stack traces in production or widening Eden Treaty route status unions.
 */
export const observabilityPlugin = new Elysia({
  name: "plugin:observability",
})
  .onRequest(({ request }) => {
    getOrCreateMeta(request);
  })
  .derive({ as: "global" }, ({ request, set }) => {
    const { requestId } = getOrCreateMeta(request);
    set.headers["x-request-id"] = requestId;
    return { requestId };
  })
  .onAfterResponse(
    { as: "global" },
    ({ request, path, set, responseValue, requestId }) => {
      const meta = requestMetaMap.get(request);
      const durationMs =
        meta === undefined
          ? undefined
          : Math.round((performance.now() - meta.startTime) * 100) / 100;
      const status = resolveStatusCode(responseValue, set.status);
      const resolvedId =
        requestId ??
        meta?.requestId ??
        (responseValue instanceof Response
          ? responseValue.headers.get("x-request-id")
          : undefined) ??
        resolveRequestId(request);
      const context = {
        requestId: resolvedId,
        method: request.method,
        path,
        status,
        ...(durationMs === undefined ? {} : { durationMs }),
      };

      if (status >= 500) {
        logger.error("HTTP request completed", context);
      } else if (status >= 400) {
        logger.warn("HTTP request completed", context);
      } else {
        logger.info("HTTP request completed", context);
      }
    },
  )
  .onError({ as: "global" }, ({ code, error, request, path, requestId, set }) => {
    const resolvedId = requestId ?? getOrCreateMeta(request).requestId;

    if (error instanceof AppError) {
      set.status = error.status;
      return errorJsonResponse(
        error.status,
        {
          errorCode: error.errorCode,
          error: error.message,
          ...(error.details ? { ...error.details } : {}),
          requestId: resolvedId,
        },
        resolvedId,
      );
    }

    if (code === "VALIDATION") {
      set.status = 422;
      return errorJsonResponse(
        422,
        {
          errorCode: "VALIDATION_ERROR",
          error: "Invalid request payload or parameters.",
          requestId: resolvedId,
        },
        resolvedId,
      );
    }

    if (code === "PARSE") {
      set.status = 400;
      return errorJsonResponse(
        400,
        {
          errorCode: "MALFORMED_REQUEST",
          error: "Malformed request body.",
          requestId: resolvedId,
        },
        resolvedId,
      );
    }

    if (code === "NOT_FOUND") {
      set.status = 404;
      return errorJsonResponse(
        404,
        {
          errorCode: "NOT_FOUND",
          error: "Route not found.",
          requestId: resolvedId,
        },
        resolvedId,
      );
    }

    const message = getErrorMessage(error, "Internal server error.");
    logger.error("Unhandled API request error", {
      requestId: resolvedId,
      method: request.method,
      path,
      code: String(code),
      error: message,
    });

    set.status = 500;
    return errorJsonResponse(
      500,
      {
        errorCode: "INTERNAL_ERROR",
        error: isProductionEnv() ? "Internal server error." : message,
        requestId: resolvedId,
      },
      resolvedId,
    );
  });
