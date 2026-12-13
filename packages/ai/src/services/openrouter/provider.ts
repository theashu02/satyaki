import type { LanguageModel } from "ai";
import {
  createOpenRouter,
  type OpenRouterProvider,
} from "@openrouter/ai-sdk-provider";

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
