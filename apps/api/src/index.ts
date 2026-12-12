import {
  createPdfRepositoryFromEnv,
  createPdfStorageFromEnv,
} from "@satyaki/db/pdf";
import { McpConnectorManager } from "@satyaki/mcp";
import { createApp } from "./app.js";
import { createSseHub } from "./modules/events/sseHub.js";
import { getServerPort } from "./shared/config.js";

export const eventHub = createSseHub();
export const mcpManager = new McpConnectorManager();
export const pdfServices = {
  repo: createPdfRepositoryFromEnv(),
  storage: createPdfStorageFromEnv(),
};
export const app = createApp({ eventHub, mcpManager, pdfServices });

export type App = typeof app;

if (import.meta.main) {
  const port = getServerPort();
  const stopServer = () => {
    eventHub.closeAll();
    void mcpManager.disposeAll();
    void pdfServices.repo.close();
    process.removeListener("SIGINT", stopServer);
    process.removeListener("SIGTERM", stopServer);
  };

  process.once("SIGINT", stopServer);
  process.once("SIGTERM", stopServer);

  app.listen(port);
  console.info(`API listening on http://localhost:${port}`);
}
