import { closePooledPageIndexClients } from "@satyaki/knowledge-base";
import { createApp } from "./app.js";
import { getErrorMessage } from "./common/errors/app-error.js";
import { logger } from "./common/logging/logger.js";
import { getServerPort, validateStartupEnv } from "./config/env.js";
import { createApiServices } from "./services.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const services = createApiServices();
export const eventHub = services.eventHub;
export const app = createApp(services);

export type App = typeof app;

if (import.meta.main) {
  validateStartupEnv();
  const port = getServerPort();
  let stopping = false;

  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.info("Graceful shutdown initiated", { signal });

    const forceExitTimer = setTimeout(() => {
      logger.error("Graceful shutdown timed out; forcing exit", { timeoutMs: SHUTDOWN_TIMEOUT_MS });
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref();

    try {
      const drained = app.stop(false);
      services.eventHub.closeAll();
      await drained;
    } catch (error) {
      logger.error("API shutdown failed", { error: getErrorMessage(error) });
      process.exitCode = 1;
    } finally {
      const results = await Promise.allSettled([
        services.aiHarness.close(),
        services.eventHub.close(),
        services.mcpManager.disposeAll(),
        services.documentServices.repository.close(),
        services.documentQueue.close(),
        closePooledPageIndexClients(),
        services.imageChatStore?.close?.(),
        services.imageTemplateStore?.close?.(),
        services.valkeyClient?.quit(),
      ]);
      clearTimeout(forceExitTimer);
      for (const result of results) {
        if (result.status === "rejected") {
          logger.error("Resource teardown failed during shutdown", {
            error: getErrorMessage(result.reason),
          });
        }
      }
      logger.info("Graceful shutdown complete");
    }
  };

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void shutdown(signal));
  }

  app.listen({ port, idleTimeout: 120 });
  logger.info("API server listening", { url: `http://localhost:${port}` });
}
