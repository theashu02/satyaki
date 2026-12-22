import { Elysia } from "elysia";
import type { SseHub } from "./sse-hub.js";

export function createEventsRoutes(hub: SseHub) {
  return new Elysia({ name: "module:events" }).get(
    "/events",
    ({ request }) =>
      new Response(hub.subscribe(request.signal), {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      }),
  );
}
