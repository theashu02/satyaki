import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { getCorsOrigins } from "./config/env.js";
import { observabilityPlugin } from "./plugins/observability.js";
import {
  createRateLimitPlugin,
  type RateLimitPluginOptions,
} from "./plugins/rate-limit.js";
import { createApiServices, type ApiServices } from "./services.js";
import { createChatRoutes } from "./modules/compare/index.js";
import { createConnectorsRoutes } from "./modules/connectors/index.js";
import { createDocumentPdfRoutes } from "./modules/document-pdf/index.js";
import { createEventsRoutes } from "./modules/events/index.js";
import { createHealthRoutes } from "./modules/health/index.js";
import { createImagesRoutes } from "./modules/images/index.js";
import { createKnowledgeBaseRoutes } from "./modules/knowledge-base/index.js";

export function createApp(
  options?: Partial<ApiServices> & {
    sessionSecret?: string | null;
    rateLimit?: RateLimitPluginOptions;
    chatRoutesPlugin?: ReturnType<typeof createChatRoutes>;
    imagesRoutesPlugin?: ReturnType<typeof createImagesRoutes>;
  },
) {
  const {
    aiHarness,
    eventHub,
    mcpManager,
    documentServices,
    documentQueue,
    valkeyClient,
    readinessChecks,
    imageChatStore,
    imageTemplateStore,
  } = createApiServices(options);

  const streamDeps = {
    aiHarness,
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
          "X-Session-Id",
          "X-Model-Id",
          "X-RateLimit-Limit",
          "X-RateLimit-Remaining",
          "Retry-After",
        ],
      }),
    )
    .use(observabilityPlugin)
    .use(
      createRateLimitPlugin({
        client: valkeyClient,
        ...options?.rateLimit,
      }),
    )
    .use(createHealthRoutes(readinessChecks))
    .use(createEventsRoutes(eventHub))
    .use(createConnectorsRoutes(mcpManager))
    .use(
      createDocumentPdfRoutes({
        services: documentServices,
        sessionSecret: options?.sessionSecret,
        enqueueDocument: (data) => documentQueue.enqueue(data),
      }),
    )
    .use(
      createKnowledgeBaseRoutes({
        aiHarness,
        sessionSecret: options?.sessionSecret,
      }),
    )
    .use(options?.chatRoutesPlugin ?? createChatRoutes(streamDeps))
    .use(
      options?.imagesRoutesPlugin ??
        createImagesRoutes({
          aiHarness,
          chatStore: imageChatStore,
          templateStore: imageTemplateStore,
          sessionSecret: options?.sessionSecret,
        }),
    );
}
