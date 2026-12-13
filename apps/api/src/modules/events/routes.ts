import { Elysia } from "elysia";
import type { SseHub } from "./sse-hub.js";

export function createEventsRoutes(hub: SseHub) {
  return new Elysia({ name: "module:events" }).get(
    "/events",
    () =>
      new Response(hub.subscribe(), {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      }),
  );
}
