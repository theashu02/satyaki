import { Elysia } from "elysia";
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
  );

export type App = typeof app;
