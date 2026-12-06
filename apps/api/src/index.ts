import { Elysia, sse, t } from "elysia";
import { createSseHub } from "./sse/hub.js";

export const eventHub = createSseHub();

export const app = new Elysia()
  .get("/health", () => ({ status: "ok" }))
  .get(
    "/events",
    () =>
      new Response(eventHub.subscribe(), {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      }),
  )
  .post(
    "/compare",
    ({ body }) =>
      (async function* () {
        for (const modelId of body.modelIds) {
          yield sse({
            event: "model_error",
            data: {
              modelId,
              error: "Comparison model providers are not configured",
            },
          });
        }
      })(),
    {
      body: t.Object({
        prompt: t.String({ minLength: 1 }),
        conversationId: t.Optional(t.String()),
        modelIds: t.Tuple([t.String(), t.String(), t.String()]),
        judgeModel: t.String({ minLength: 1 }),
      }),
    },
  );

export type App = typeof app;

if (import.meta.main) {
  const port = Number(Bun.env.PORT ?? "4000");

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be an integer between 1 and 65535");
  }

  app.listen(port);
  console.info(`API listening on http://localhost:${port}`);
}
