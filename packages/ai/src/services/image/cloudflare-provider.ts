import { createAI, type AI } from "agents/models/ai-sdk";
import { requireEnv } from "../../common/config/env.js";

let cachedAI: AI | null = null;
let cachedKey: string | null = null;

export function getCloudflareAI(): AI {
  const { CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_API_TOKEN: apiToken } =
    requireEnv("CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN");
  const cacheKey = `${accountId}\0${apiToken}`;

  if (!cachedAI || cachedKey !== cacheKey) {
    cachedAI = createAI({ accountId, apiToken });
    cachedKey = cacheKey;
  }

  return cachedAI;
}
