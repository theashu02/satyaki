import { Elysia, sse } from "elysia";
import { isMockStreamEnabled } from "../../shared/config.js";
import { resolvePdfPrincipal } from "../pdf/session.js";
import { CompareBodySchema } from "./compare.schema.js";
import { streamCompare, type StreamCompareDeps } from "./compare.service.js";

function createChatStreamPlugin<const TPrefix extends "/compare" | "/chat">(
  prefix: TPrefix,
  deps?: StreamCompareDeps,
) {
  return new Elysia({
    name: `module:${prefix}`,
    prefix,
  }).post(
    "/",
    ({ body, request }) => {
      const principal = resolvePdfPrincipal(request, {
        sessionSecret: deps?.sessionSecret,
      });
      const idempotencyHeader = request.headers.get("idempotency-key")?.trim();
      const inputWithRequestId =
        idempotencyHeader && !body.requestId
          ? { ...body, requestId: idempotencyHeader }
          : body;

      return (async function* () {
        for await (const event of streamCompare({
          input: inputWithRequestId,
          ownerId: principal?.ownerId,
          signal: request.signal,
          isMock: isMockStreamEnabled(),
          deps,
        })) {
          yield sse({ event: event.event, data: event.data });
        }
      })();
    },
    {
      body: CompareBodySchema,
    },
  );
}

export function createCompareRoutes(deps?: StreamCompareDeps) {
  return createChatStreamPlugin("/compare", deps);
}

export function createChatRoutes(deps?: StreamCompareDeps) {
  return createChatStreamPlugin("/chat", deps);
}

export const compareRoutes = createCompareRoutes();
