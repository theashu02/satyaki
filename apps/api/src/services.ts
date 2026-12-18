import {
  createDocumentRepositoryFromEnv,
  createDocumentStorageFromEnv,
} from "@satyaki/db/documents";
import { McpConnectorManager } from "@satyaki/mcp";
import type { DocumentPdfServices } from "./modules/document-pdf/model.js";
import { createSseHub, type SseHub } from "./modules/events/index.js";

export interface ApiServices {
  eventHub: SseHub;
  mcpManager: McpConnectorManager;
  documentServices: DocumentPdfServices;
}

export function createApiServices(
  overrides?: Partial<ApiServices>,
): ApiServices {
  return {
    eventHub: overrides?.eventHub ?? createSseHub(),
    mcpManager: overrides?.mcpManager ?? new McpConnectorManager(),
    documentServices: overrides?.documentServices ?? {
      repository: createDocumentRepositoryFromEnv(),
      storage: createDocumentStorageFromEnv(),
    },
  };
}
