import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import type { PdfToolServices } from "@satyaki/ai-agents/pdf";
import {
  createPdfRepositoryFromEnv,
  createPdfStorageFromEnv,
} from "@satyaki/db/pdf";
import { McpConnectorManager } from "@satyaki/mcp";
import {
  createChatRoutes,
  createCompareRoutes,
} from "./modules/compare/index.js";
import { createConnectorsRoutes } from "./modules/connectors/index.js";
import { createEventsRoutes, createSseHub, type SseHub } from "./modules/events/index.js";
import { healthRoutes } from "./modules/health/index.js";
import { createPdfRoutes } from "./modules/pdf/index.js";
import { createImagesRoutes, imagesRoutes } from "./modules/images/index.js";
import { getCorsOrigins } from "./config/env.js";

export function createApp(options?: {
  eventHub?: SseHub;
  mcpManager?: McpConnectorManager;
  pdfServices?: PdfToolServices;
  sessionSecret?: string | null;
  compareRoutesPlugin?: ReturnType<typeof createCompareRoutes>;
  chatRoutesPlugin?: ReturnType<typeof createChatRoutes>;
  imagesRoutesPlugin?: ReturnType<typeof createImagesRoutes>;
}) {
  const hub = options?.eventHub ?? createSseHub();
  const mcpManager = options?.mcpManager ?? new McpConnectorManager();
  const pdfServices: PdfToolServices = options?.pdfServices ?? {
    repo: createPdfRepositoryFromEnv(),
    storage: createPdfStorageFromEnv(),
  };

  const streamDeps = {
    mcpManager,
    pdfServices,
    sessionSecret: options?.sessionSecret,
  };

  return new Elysia({ prefix: "/api" })
    .use(
      cors({
        origin: getCorsOrigins(),
        credentials: true,
        methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: [
          "Content-Type",
          "Authorization",
          "Idempotency-Key",
          "Range",
        ],
        exposeHeaders: [
          "Content-Range",
          "Accept-Ranges",
          "Content-Disposition",
          "ETag",
        ],
      }),
    )
    .use(healthRoutes)
    .use(createEventsRoutes(hub))
    .use(createConnectorsRoutes(mcpManager))
    .use(
      createPdfRoutes({
        repo: pdfServices.repo,
        storage: pdfServices.storage,
        sessionSecret: options?.sessionSecret,
      }),
    )
    .use(options?.compareRoutesPlugin ?? createCompareRoutes(streamDeps))
    .use(options?.chatRoutesPlugin ?? createChatRoutes(streamDeps))
    .use(options?.imagesRoutesPlugin ?? imagesRoutes);
}
