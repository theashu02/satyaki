import { Elysia } from "elysia";
import { env } from "./config/env";
import { closeConnections, initConnections } from "./db";
import { logger, requestLogger } from "./logger";
import { chatRoutes } from "./routes/chat";
import { healthRoutes } from "./routes/health";

const serverLog = logger.scoped("server");

serverLog.info("starting AI Backend...");

await initConnections().catch((error) => {
  serverLog.warn("startup connection failed (will retry on demand)", {
    error: error instanceof Error ? error.message : String(error),
  });
});

const app = new Elysia()
  .use(requestLogger)
  .get("/", () => ({ name: "satyaki-ai-backend", status: "running" }))
  .use(healthRoutes)
  .use(chatRoutes)
  .listen(env.PORT);

serverLog.ok("ready", {
  url: `http://${app.server?.hostname}:${app.server?.port}`,
  logLevel: env.LOG_LEVEL,
});

const shutdown = async (signal: string) => {
  serverLog.info("shutting down", { signal });
  await app.stop();
  await closeConnections();
  process.exit(0);
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
