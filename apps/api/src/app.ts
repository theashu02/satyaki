import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { getCorsOrigins } from "./config/env.js";
import { observabilityPlugin } from "./plugins/observability.js";
import { createApiServices, type ApiServices } from "./services.js";
import {
  createChatRoutes,
  createCompareRoutes,
} from "./modules/compare/index.js";
import { createConnectorsRoutes } from "./modules/connectors/index.js";
import { createDocumentPdfRoutes } from "./modules/document-pdf/index.js";
import { createEventsRoutes } from "./modules/events/index.js";
import { healthRoutes } from "./modules/health/index.js";
import { createImagesRoutes } from "./modules/images/index.js";
import { createKnowledgeBaseRoutes } from "./modules/knowledge-base/index.js";

export function createApp(
  options?: Partial<ApiServices> & {
    sessionSecret?: string | null;
    compareRoutesPlugin?: ReturnType<typeof createCompareRoutes>;
    chatRoutesPlugin?: ReturnType<typeof createChatRoutes>;
    imagesRoutesPlugin?: ReturnType<typeof createImagesRoutes>;
  },
) {
  const { eventHub, mcpManager, documentServices, imageCatalog } =
    createApiServices(options);

  const streamDeps = {
    mcpManager,
    documentServices,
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
          "X-Request-Id",
        ],
        exposeHeaders: [
          "Content-Range",
          "Accept-Ranges",
          "Content-Disposition",
          "ETag",
          "X-Request-Id",
        ],
      }),
    )
    .use(observabilityPlugin)
    .use(healthRoutes)
    .use(createEventsRoutes(eventHub))
    .use(createConnectorsRoutes(mcpManager))
    .use(
      createDocumentPdfRoutes({
        services: documentServices,
        sessionSecret: options?.sessionSecret,
      }),
    )
    .use(
      createKnowledgeBaseRoutes({
        sessionSecret: options?.sessionSecret,
      }),
    )
    .use(options?.compareRoutesPlugin ?? createCompareRoutes(streamDeps))
    .use(options?.chatRoutesPlugin ?? createChatRoutes(streamDeps))
    .use(
      options?.imagesRoutesPlugin ??
        createImagesRoutes({
          catalog: imageCatalog,
          sessionSecret: options?.sessionSecret,
        }),
    );
}
