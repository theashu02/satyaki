import { Elysia } from "elysia";
import { env } from "../config/env";
import { DEFAULT_MODELS } from "../llm";

export const healthRoutes = new Elysia({ prefix: "/health" }).get("/", () => ({
  status: "ok",
  llm: {
    provider: "openrouter",
    configured: Boolean(env.OPENROUTER_API_KEY),
    defaultChatModel: DEFAULT_MODELS.chat,
    fastModel: DEFAULT_MODELS.fast,
  },
  mongodb: {
    configured: Boolean(env.MONGODB_URI),
    dbName: env.MONGODB_DB_NAME,
  },
  valkey: {
    configured: Boolean(env.VALKEY_URL),
  },
}));
