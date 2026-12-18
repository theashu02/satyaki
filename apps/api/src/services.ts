import {
  createLatexCompilerClientFromEnv,
  type DocumentAgentServices,
} from "@satyaki/ai-agents";
import {
  createDocumentRepositoryFromEnv,
  createDocumentStorageFromEnv,
} from "@satyaki/db/documents";
import { McpConnectorManager } from "@satyaki/mcp";
import { createSseHub, type SseHub } from "./modules/events/index.js";

export interface ApiServices {
  eventHub: SseHub;
  mcpManager: McpConnectorManager;
  documentServices: DocumentAgentServices;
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
      compiler: createLatexCompilerClientFromEnv(),
    },
  };
}
