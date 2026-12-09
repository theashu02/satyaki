import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { compareRoutes } from "./modules/compare/compare.routes.js";
import { createEventsRoutes } from "./modules/events/events.routes.js";
import type { SseHub } from "./modules/events/sseHub.js";
import { createSseHub } from "./modules/events/sseHub.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { createImagesRoutes, imagesRoutes } from "./routes/images.js";
import { getCorsOrigins } from "./shared/config.js";

export function createApp(options?: {
  eventHub?: SseHub;
  imagesRoutesPlugin?: ReturnType<typeof createImagesRoutes>;
}) {
  const hub = options?.eventHub ?? createSseHub();

  return new Elysia({ prefix: "/api" })
    .use(
      cors({
        origin: getCorsOrigins(),
        credentials: true,
        methods: ["GET", "POST", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
      }),
    )
    .use(healthRoutes)
    .use(createEventsRoutes(hub))
    .use(compareRoutes)
    .use(options?.imagesRoutesPlugin ?? imagesRoutes);
}
