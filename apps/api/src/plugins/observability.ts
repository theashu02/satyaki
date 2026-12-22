import { Elysia } from "elysia";
import { AppError } from "../common/errors/app-error.js";
import { logger } from "../common/logging/logger.js";
import { isProductionEnv } from "../config/env.js";

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

function resolveRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id")?.trim();
  if (incoming && SAFE_REQUEST_ID_RE.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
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
 * Propagates X-Request-Id and normalizes AppError / Elysia errors into
 * consistent JSON envelopes without leaking stack traces in production or
 * widening Eden Treaty route status unions.
 */
export const observabilityPlugin = new Elysia({
  name: "plugin:observability",
})
  .derive({ as: "global" }, ({ request, set }) => {
    const requestId = resolveRequestId(request);
    set.headers["x-request-id"] = requestId;
    return { requestId };
  })
  .onError({ as: "global" }, ({ code, error, request, requestId }) => {
    const resolvedId = requestId ?? resolveRequestId(request);

    if (error instanceof AppError) {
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

    const message =
      error instanceof Error ? error.message : "Internal server error.";
    logger.error("Unhandled API request error", {
      requestId: resolvedId,
      method: request.method,
      path: new URL(request.url).pathname,
      code: String(code),
      error: message,
    });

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
