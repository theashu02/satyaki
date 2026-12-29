import {
  createOpenRouter,
  type OpenRouterChatSettings,
  type OpenRouterProvider,
} from "@openrouter/ai-sdk-provider";
import { env, requireEnvKey } from "../config/env";
import { withLogging } from "../logger";

let cachedProvider: OpenRouterProvider | null = null;
let cachedApiKey: string | null = null;

export const DEFAULT_MODELS = {
  chat: env.DEFAULT_CHAT_MODEL,
  fast: env.FAST_MODEL ?? env.DEFAULT_CHAT_MODEL,
} as const;

export const getOpenRouter = withLogging(
  "llm.getOpenRouter",
  (): OpenRouterProvider => {
    const apiKey = requireEnvKey("OPENROUTER_API_KEY");

    if (!cachedProvider || cachedApiKey !== apiKey) {
      cachedProvider = createOpenRouter({
        apiKey,
        compatibility: "strict",
        appName: "Satyaki",
        appUrl: env.APP_URL,
      });
      cachedApiKey = apiKey;
    }

    return cachedProvider;
  },
  undefined,
  { level: "debug" },
);

export const getChatModel = withLogging(
  "llm.getChatModel",
  (modelId: string = DEFAULT_MODELS.chat, settings?: OpenRouterChatSettings) => {
    return getOpenRouter().chat(modelId, settings);
  },
  (modelId = DEFAULT_MODELS.chat) => ({ modelId }),
  { level: "debug" },
);

export const getFastModel = withLogging(
  "llm.getFastModel",
  (settings?: OpenRouterChatSettings) => {
    return getChatModel(DEFAULT_MODELS.fast, settings);
  },
  () => ({ modelId: DEFAULT_MODELS.fast }),
  { level: "debug" },
);
