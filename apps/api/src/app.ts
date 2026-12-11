import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { McpConnectorManager } from "@satyaki/mcp";
import { createCompareRoutes } from "./modules/compare/compare.routes.js";
import { createConnectorsRoutes } from "./modules/connectors/connectors.routes.js";
import { createEventsRoutes } from "./modules/events/events.routes.js";
import type { SseHub } from "./modules/events/sseHub.js";
import { createSseHub } from "./modules/events/sseHub.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { createImagesRoutes, imagesRoutes } from "./routes/images.js";
import { getCorsOrigins } from "./shared/config.js";

export function createApp(options?: {
  eventHub?: SseHub;
  mcpManager?: McpConnectorManager;
  compareRoutesPlugin?: ReturnType<typeof createCompareRoutes>;
  imagesRoutesPlugin?: ReturnType<typeof createImagesRoutes>;
}) {
  const hub = options?.eventHub ?? createSseHub();
  const mcpManager = options?.mcpManager ?? new McpConnectorManager();

  return new Elysia({ prefix: "/api" })
    .use(
      cors({
        origin: getCorsOrigins(),
        credentials: true,
        methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
      }),
    )
    .use(healthRoutes)
    .use(createEventsRoutes(hub))
    .use(createConnectorsRoutes(mcpManager))
    .use(options?.compareRoutesPlugin ?? createCompareRoutes({ mcpManager }))
    .use(options?.imagesRoutesPlugin ?? imagesRoutes);
}
