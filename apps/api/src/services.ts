import path from "node:path";
import { createSatyakiHarness, type SatyakiHarness } from "@satyaki/ai";
import { createValkeyClient, createValkeyPubSub, pingValkey } from "@satyaki/cache";
import {
  createDocumentRepositoryFromEnv,
  createDocumentStorageFromEnv,
} from "@satyaki/db/documents";
import type { ImageChatStore, ImageTemplateStore } from "@satyaki/db/images";
import { createDbMcpConnectionStoreFromEnv } from "@satyaki/db/mcp";
import {
  createDocumentQueue,
  enqueueDocument as enqueueKbDocument,
  type DocumentJobData,
} from "@satyaki/knowledge-base";
import {
  FileMcpConnectionStore,
  KvOAuthStateStore,
  McpConnectorManager,
  type McpConnectionRecord,
  type McpConnectionStore,
} from "@satyaki/mcp";
import type { SseEvent } from "@satyaki/types";
import { logger } from "./common/logging/logger.js";
import { getSseMaxSubscribers, getValkeyUrl, isProductionEnv, isTestEnv } from "./config/env.js";
import type { DocumentPdfServices } from "./modules/document-pdf/model.js";
import { createSseHub, type SseHub } from "./modules/events/index.js";
import type { CheckOutcome, HealthRoutesDeps } from "./modules/health/index.js";
import {
  createLazyDefaultImageChatStore,
  createLazyDefaultImageTemplateStore,
} from "./modules/images/index.js";

const READINESS_TIMEOUT_MS = 2_000;

export type ValkeyClientInstance = ReturnType<typeof createValkeyClient>;

export interface DocumentQueueService {
  enqueue(data: DocumentJobData): Promise<void>;
  close(): Promise<void>;
}

export interface ApiServices {
  aiHarness: SatyakiHarness;
  eventHub: SseHub;
  mcpManager: McpConnectorManager;
  documentServices: DocumentPdfServices;
  documentQueue: DocumentQueueService;
  valkeyClient: ValkeyClientInstance | null;
  readinessChecks: HealthRoutesDeps;
  imageChatStore?: ImageChatStore;
  imageTemplateStore?: ImageTemplateStore;
}

function createMcpStoreFromEnv(): McpConnectionStore {
  const configuredPath = Bun.env.MCP_STORE_PATH?.trim();
  if (!isTestEnv()) {
    const dbStore = createDbMcpConnectionStoreFromEnv<McpConnectionRecord>();
    if (dbStore) return dbStore;
    if (isProductionEnv() && !configuredPath) {
      throw new Error(
        "MCP connector storage requires MONGODB_URI, DATABASE_URL, or an explicit MCP_STORE_PATH in production.",
      );
    }
  }
  return new FileMcpConnectionStore(
    configuredPath || path.resolve(import.meta.dir, "..", ".satyaki", "mcp-connectors.json"),
  );
}

function withinTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
    timer.unref?.();
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

function createManagedDocumentQueue(valkeyUrl?: string): DocumentQueueService {
  let queue: ReturnType<typeof createDocumentQueue> | null = null;
  let warned = false;

  return {
    async enqueue(data) {
      if (!valkeyUrl) {
        if (!isTestEnv() && !warned) {
          warned = true;
          logger.warn(
            "Skipping knowledge-base document enqueue because VALKEY_URL is not configured",
          );
        }
        return;
      }
      queue ??= createDocumentQueue();
      await enqueueKbDocument(queue, data);
    },
    async close() {
      const active = queue;
      queue = null;
      await active?.close();
    },
  };
}

export function createApiServices(overrides?: Partial<ApiServices>): ApiServices {
  const valkeyUrl = isTestEnv() ? undefined : getValkeyUrl();
  const valkeyClient =
    overrides?.valkeyClient !== undefined
      ? overrides.valkeyClient
      : valkeyUrl
        ? createValkeyClient(valkeyUrl)
        : null;

  if (valkeyClient && overrides?.valkeyClient === undefined) {
    valkeyClient.on("error", (error: Error) =>
      logger.warn("Valkey client error", { error: error.message }),
    );
  }

  const eventHub =
    overrides?.eventHub ??
    createSseHub({
      maxSubscribers: getSseMaxSubscribers(),
      ...(valkeyUrl && {
        transport: createValkeyPubSub<SseEvent>({
          url: valkeyUrl,
          channel: "satyaki:events",
          onError: (error) => logger.warn("SSE Valkey pub/sub error", { error: error.message }),
        }),
        onTransportError: (error) =>
          logger.warn("SSE transport delivery error", { error: error.message }),
      }),
    });

  const mcpManager =
    overrides?.mcpManager ??
    new McpConnectorManager({
      store: createMcpStoreFromEnv(),
      ...(valkeyClient && {
        oauthStates: new KvOAuthStateStore({
          set: async (key, value, ttlMs) => {
            await valkeyClient.set(key, value, "PX", Math.max(1, ttlMs));
          },
          getAndDelete: (key) => valkeyClient.getdel(key),
        }),
      }),
    });

  const documentServices = overrides?.documentServices ?? {
    repository: createDocumentRepositoryFromEnv(),
    storage: createDocumentStorageFromEnv(),
  };

  const readinessChecks: HealthRoutesDeps = overrides?.readinessChecks ?? {
    async checkValkey(): Promise<CheckOutcome> {
      if (!valkeyClient) return "skipped";
      return (await pingValkey(valkeyClient, READINESS_TIMEOUT_MS)) ? "ok" : "failed";
    },
    async checkDatabase(): Promise<CheckOutcome> {
      if (isTestEnv() || (!Bun.env.MONGODB_URI?.trim() && !Bun.env.DATABASE_URL?.trim())) {
        return "skipped";
      }
      try {
        await withinTimeout(
          documentServices.repository.getArtifactDocumentById("__readiness__"),
          READINESS_TIMEOUT_MS,
        );
        return "ok";
      } catch {
        return "failed";
      }
    },
  };

  return {
    aiHarness: overrides?.aiHarness ?? createSatyakiHarness(),
    eventHub,
    mcpManager,
    documentServices,
    documentQueue: overrides?.documentQueue ?? createManagedDocumentQueue(valkeyUrl),
    valkeyClient,
    readinessChecks,
    imageChatStore: overrides?.imageChatStore ?? createLazyDefaultImageChatStore(),
    imageTemplateStore: overrides?.imageTemplateStore ?? createLazyDefaultImageTemplateStore(),
  };
}
