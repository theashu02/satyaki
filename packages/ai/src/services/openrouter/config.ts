import { getEnv } from "../../common/config/env.js";

export const FREE_ROUTER_MODEL_ID = "openrouter/free";

export const DEFAULT_CHAT_MODEL = getEnv(
  "DEFAULT_CHAT_MODEL",
  FREE_ROUTER_MODEL_ID,
);
