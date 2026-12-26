import { Elysia } from "elysia";
import { isMockStreamEnabled } from "../../config/env.js";
import { createOptionalAuthPlugin } from "../../plugins/auth.js";
import { CompareBodySchema } from "./model.js";
import { createChatStreamResponse, type StreamCompareDeps } from "./service.js";

export function createChatRoutes(deps?: StreamCompareDeps) {
  return new Elysia({
    name: "module:chat",
    prefix: "/chat",
  })
    .use(createOptionalAuthPlugin(deps?.sessionSecret))
    .post(
      "/",
      ({ body, request, principal }) => {
        const idempotencyHeader = request.headers.get("idempotency-key")?.trim();
        const inputWithRequestId =
          idempotencyHeader && !body.requestId ? { ...body, requestId: idempotencyHeader } : body;

        return createChatStreamResponse({
          input: inputWithRequestId,
          ownerId: principal?.ownerId,
          signal: request.signal,
          isMock: isMockStreamEnabled(),
          deps,
        });
      },
      { body: CompareBodySchema },
    );
}
