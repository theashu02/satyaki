import { createApp } from "./app.js";
import { logger } from "./common/logging/logger.js";
import { getServerPort, validateStartupEnv } from "./config/env.js";
import {
  closeDefaultImageChatStore,
  closeDefaultImageTemplateStore,
} from "./modules/images/index.js";
import { createApiServices } from "./services.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const services = createApiServices();
export const { eventHub, mcpManager, documentServices, documentQueue } =
  services;
export const app = createApp(services);

export type App = typeof app;

if (import.meta.main) {
  validateStartupEnv();
  const port = getServerPort();
  let stopping = false;

  const stopServer = async () => {
    if (stopping) return;
    stopping = true;
    logger.info("Graceful shutdown initiated");

    const forceExitTimer = setTimeout(() => {
      logger.error("Graceful shutdown timed out; forcing exit", {
        timeoutMs: SHUTDOWN_TIMEOUT_MS,
      });
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref();

    try {
      const drained = app.stop(false);
      eventHub.closeAll();
      await drained;
    } finally {
      const results = await Promise.allSettled([
        eventHub.close(),
        mcpManager.disposeAll(),
        documentServices.repository.close(),
        documentQueue.close(),
        services.imageChatStore?.close?.() ?? closeDefaultImageChatStore(),
        services.imageTemplateStore?.close?.() ??
          closeDefaultImageTemplateStore(),
        services.valkeyClient ? services.valkeyClient.quit() : Promise.resolve(),
      ]);
      clearTimeout(forceExitTimer);
      for (const result of results) {
        if (result.status === "rejected") {
          logger.error("Resource teardown failed during shutdown", {
            error:
              result.reason instanceof Error
                ? result.reason.message
                : String(result.reason),
          });
        }
      }
      logger.info("Graceful shutdown complete");
    }
  };

  const onSignal = (signal: string) => {
    logger.info("Received shutdown signal", { signal });
    void stopServer().catch((error) => {
      logger.error("API shutdown failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      process.exitCode = 1;
    });
  };

  process.once("SIGINT", () => onSignal("SIGINT"));
  process.once("SIGTERM", () => onSignal("SIGTERM"));

  app.listen({ port, idleTimeout: 120 });
  logger.info("API server listening", { url: `http://localhost:${port}` });
}
