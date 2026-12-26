import type { LanguageModel } from "ai";
import {
  createOpenRouter,
  type OpenRouterProvider,
} from "@openrouter/ai-sdk-provider";
import { getEnv, requireEnv } from "../../common/config/env.js";

let cachedProvider: OpenRouterProvider | null = null;
let cachedApiKey: string | null = null;

export function getOpenRouter(): OpenRouterProvider {
  const { OPENROUTER_API_KEY: apiKey } = requireEnv("OPENROUTER_API_KEY");

  if (!cachedProvider || cachedApiKey !== apiKey) {
    cachedProvider = createOpenRouter({
      apiKey,
      compatibility: "strict",
      headers: {
        "HTTP-Referer": getEnv("APP_URL", "http://localhost:3000"),
        "X-Title": "Satyaki",
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedProvider;
}

export function getModel(
  modelId: string,
  options?: { disableReasoning?: boolean },
): LanguageModel {
  if (options?.disableReasoning) {
    return getOpenRouter().chat(modelId, {
      reasoning: { enabled: false, exclude: true, effort: "minimal" },
    });
  }
  return getOpenRouter().chat(modelId);
}
