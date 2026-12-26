import path from "node:path";
import {
  createValkeyClient,
  createValkeyPubSub,
  pingValkey,
} from "@satyaki/cache";
import {
  createDocumentRepositoryFromEnv,
  createDocumentStorageFromEnv,
} from "@satyaki/db/documents";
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
  type OAuthPendingStateStore,
} from "@satyaki/mcp";
import type { SseEvent } from "@satyaki/types";
import { logger } from "./common/logging/logger.js";
import {
  getSseMaxSubscribers,
  getValkeyUrl,
  isProductionEnv,
  isTestEnv,
} from "./config/env.js";
import type { DocumentPdfServices } from "./modules/document-pdf/model.js";
import { createSseHub, type SseHub } from "./modules/events/index.js";
import type { CheckOutcome, HealthRoutesDeps } from "./modules/health/index.js";
import type { ImageChatStore, ImageTemplateStore } from "@satyaki/db/images";
import {
  createLazyDefaultImageChatStore,
  createLazyDefaultImageTemplateStore,
} from "./modules/images/index.js";

const GET_AND_DELETE_SCRIPT = `
local val = redis.call("GET", KEYS[1])
if val then
  redis.call("DEL", KEYS[1])
end
return val
`;

export type ValkeyClientInstance = ReturnType<typeof createValkeyClient>;

export interface DocumentQueueService {
  enqueue(data: DocumentJobData): Promise<void>;
  close(): Promise<void>;
}

export interface ApiServices {
  eventHub: SseHub;
  mcpManager: McpConnectorManager;
  documentServices: DocumentPdfServices;
  documentQueue: DocumentQueueService;
  valkeyClient: ValkeyClientInstance | null;
  readinessChecks: HealthRoutesDeps;
  imageChatStore?: ImageChatStore;
  imageTemplateStore?: ImageTemplateStore;
}

function resolveDefaultMcpStorePath(): string {
  const configured = process.env.MCP_STORE_PATH?.trim();
  if (configured) {
    return configured;
  }
  return path.resolve(import.meta.dir, "..", ".satyaki", "mcp-connectors.json");
}

function createMcpStoreFromEnv(): McpConnectionStore {
  if (!isTestEnv()) {
    const dbStore = createDbMcpConnectionStoreFromEnv<McpConnectionRecord>();
    if (dbStore) {
      return dbStore;
    }
    if (isProductionEnv() && !process.env.MCP_STORE_PATH?.trim()) {
      throw new Error(
        "MCP connector storage requires MONGODB_URI, DATABASE_URL, or an explicit MCP_STORE_PATH in production.",
      );
    }
  }
  return new FileMcpConnectionStore(resolveDefaultMcpStorePath());
}

function createValkeyOAuthStateStore(
  client: ValkeyClientInstance,
): OAuthPendingStateStore {
  return new KvOAuthStateStore({
    async set(key, value, ttlMs) {
      await client.set(key, value, "PX", Math.max(1, ttlMs));
    },
    async getAndDelete(key) {
      const value = await client.eval(GET_AND_DELETE_SCRIPT, 1, key);
      return typeof value === "string" ? value : null;
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Check timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createManagedDocumentQueue(): DocumentQueueService {
  let queue: ReturnType<typeof createDocumentQueue> | null = null;
  let warnedMissingValkey = false;

  return {
    async enqueue(data: DocumentJobData): Promise<void> {
      const valkeyUrl = getValkeyUrl();
      if (!valkeyUrl) {
        if (!warnedMissingValkey) {
          warnedMissingValkey = true;
          logger.warn(
            "Skipping knowledge-base document enqueue because VALKEY_URL is not configured",
          );
        }
        return;
      }
      queue ??= createDocumentQueue();
      await enqueueKbDocument(queue, data);
    },
    async close(): Promise<void> {
      if (!queue) return;
      const active = queue;
      queue = null;
      await active.close();
    },
  };
}

export function createApiServices(
  overrides?: Partial<ApiServices>,
): ApiServices {
  const valkeyUrl = isTestEnv() ? undefined : getValkeyUrl();
  const valkeyClient =
    overrides?.valkeyClient !== undefined
      ? overrides.valkeyClient
      : valkeyUrl
        ? createValkeyClient(valkeyUrl)
        : null;

  if (valkeyClient && overrides?.valkeyClient === undefined) {
    valkeyClient.on("error", (error: Error) => {
      logger.warn("Valkey client error", { error: error.message });
    });
  }

  const eventHub =
    overrides?.eventHub ??
    createSseHub({
      maxSubscribers: getSseMaxSubscribers(),
      ...(valkeyUrl
        ? {
            transport: createValkeyPubSub<SseEvent>({
              url: valkeyUrl,
              channel: "satyaki:events",
              onError: (error) => {
                logger.warn("SSE Valkey pub/sub error", {
                  error: error.message,
                });
              },
            }),
            onTransportError: (error) => {
              logger.warn("SSE transport delivery error", {
                error: error.message,
              });
            },
          }
        : {}),
    });

  const mcpManager =
    overrides?.mcpManager ??
    new McpConnectorManager({
      store: createMcpStoreFromEnv(),
      ...(valkeyClient
        ? { oauthStates: createValkeyOAuthStateStore(valkeyClient) }
        : {}),
    });

  const documentServices = overrides?.documentServices ?? {
    repository: createDocumentRepositoryFromEnv(),
    storage: createDocumentStorageFromEnv(),
  };

  const readinessChecks: HealthRoutesDeps = overrides?.readinessChecks ?? {
    async checkValkey(): Promise<CheckOutcome> {
      if (!valkeyClient) return "skipped";
      return (await pingValkey(valkeyClient, 2_000)) ? "ok" : "failed";
    },
    async checkDatabase(): Promise<CheckOutcome> {
      const hasExternalDb = Boolean(
        process.env.MONGODB_URI?.trim() || process.env.DATABASE_URL?.trim(),
      );
      if (!hasExternalDb || isTestEnv()) return "skipped";
      try {
        await withTimeout(
          documentServices.repository.getArtifactDocumentById("__readiness__"),
          2_000,
        );
        return "ok";
      } catch {
        return "failed";
      }
    },
  };

  return {
    eventHub,
    mcpManager,
    documentServices,
    documentQueue: overrides?.documentQueue ?? createManagedDocumentQueue(),
    valkeyClient,
    readinessChecks,
    imageChatStore:
      overrides?.imageChatStore ?? createLazyDefaultImageChatStore(),
    imageTemplateStore:
      overrides?.imageTemplateStore ?? createLazyDefaultImageTemplateStore(),
  };
}
