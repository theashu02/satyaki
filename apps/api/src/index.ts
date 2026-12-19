import { createApp } from "./app.js";
import { getServerPort } from "./config/env.js";
import { createApiServices } from "./services.js";
import { closeDefaultImageCatalog } from "./modules/images/index.js";

const services = createApiServices();
export const { eventHub, mcpManager, documentServices } = services;
export const app = createApp(services);

export type App = typeof app;

if (import.meta.main) {
  const port = getServerPort();
  let stopping = false;
  const stopServer = async () => {
    if (stopping) return;
    stopping = true;
    try {
      const drained = app.stop(false);
      eventHub.closeAll();
      await drained;
    } finally {
      await Promise.all([
        mcpManager.disposeAll(),
        documentServices.repository.close(),
        closeDefaultImageCatalog(),
      ]);
    }
  };
  const onSignal = () => {
    void stopServer().catch((error) => {
      console.error("API shutdown failed", error);
      process.exitCode = 1;
    });
  };

  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  app.listen(port);
  console.info(`API listening on http://localhost:${port}`);
}
