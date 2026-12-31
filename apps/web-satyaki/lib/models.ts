export interface ChatModelOption {
  id: string;
  label: string;
  provider: string;
}

export const CHAT_MODEL_OPTIONS: readonly ChatModelOption[] = [
  {
    id: "google/gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash Lite",
    provider: "Google",
  },
  {
    id: "openai/gpt-4o-mini",
    label: "GPT-4o Mini",
    provider: "OpenAI",
  },
  {
    id: "deepseek/deepseek-v4.1-flash",
    label: "DeepSeek V4.1 Flash",
    provider: "DeepSeek",
  },
  {
    id: "anthropic/claude-3.5-haiku",
    label: "Claude 3.5 Haiku",
    provider: "Anthropic",
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    label: "Llama 3.3 70B",
    provider: "Meta",
  },
  {
    id: "openrouter/free",
    label: "OpenRouter Free",
    provider: "OpenRouter",
  },
];

export const DEFAULT_CHAT_MODEL_ID = CHAT_MODEL_OPTIONS[0]!.id;

export function getChatModelLabel(modelId: string): string {
  return CHAT_MODEL_OPTIONS.find((item) => item.id === modelId)?.label ?? modelId;
}
