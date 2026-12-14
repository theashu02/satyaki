import {
  createLatexCompilerClientFromEnv,
  type DocumentAgentServices,
} from "@satyaki/ai-agents";
import {
  createDocumentRepositoryFromEnv,
  createDocumentStorageFromEnv,
} from "@satyaki/db/documents";
import { McpConnectorManager } from "@satyaki/mcp";
import { createApp } from "./app.js";
import { getServerPort } from "./config/env.js";
import { createSseHub } from "./modules/events/index.js";

export const eventHub = createSseHub();
export const mcpManager = new McpConnectorManager();
export const documentServices: DocumentAgentServices = {
  repository: createDocumentRepositoryFromEnv(),
  storage: createDocumentStorageFromEnv(),
  compiler: createLatexCompilerClientFromEnv(),
};
export const app = createApp({
  eventHub,
  mcpManager,
  documentServices,
});

export type App = typeof app;

if (import.meta.main) {
  const port = getServerPort();
  const stopServer = () => {
    eventHub.closeAll();
    void mcpManager.disposeAll();
    void documentServices.repository.close();
    process.removeListener("SIGINT", stopServer);
    process.removeListener("SIGTERM", stopServer);
  };

  process.once("SIGINT", stopServer);
  process.once("SIGTERM", stopServer);

  app.listen(port);
  console.info(`API listening on http://localhost:${port}`);
}
