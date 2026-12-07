import type { LanguageModel } from "ai";
import {
  createOpenRouter,
  type OpenRouterProvider,
} from "@openrouter/ai-sdk-provider";

export const DEFAULT_ARENA_MODELS = [
  "openrouter/free",
  "openrouter/free",
  "openrouter/free",
] as const;

export const DEFAULT_JUDGE_MODEL = "openrouter/free";

export interface ModelDefinition {
  id: string;
  provider: string;
  capabilities: readonly string[];
}

export const modelRegistry: readonly ModelDefinition[] = DEFAULT_ARENA_MODELS.map(
  (id) => ({
    id,
    provider: "openrouter",
    capabilities: ["streaming", "chat"],
  }),
);

let cachedProvider: OpenRouterProvider | null = null;
let cachedApiKey: string | null = null;

export function getOpenRouter(): OpenRouterProvider {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing OPENROUTER_API_KEY environment variable. Configure it in apps/api/.env before invoking OpenRouter models.",
    );
  }

  if (!cachedProvider || cachedApiKey !== apiKey) {
    const appUrl = process.env.APP_URL?.trim() || "http://localhost:3000";
    cachedProvider = createOpenRouter({
      apiKey,
      compatibility: "strict",
      headers: {
        "HTTP-Referer": appUrl,
        "X-Title": "Satyaki",
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedProvider;
}

export function getModel(modelId: string): LanguageModel {
  return getOpenRouter().chat(modelId);
}
