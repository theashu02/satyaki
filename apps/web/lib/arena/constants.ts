import type { WebSearchMode } from "@satyaki/types";

interface ArenaModelOption {
  id: string;
  label: string;
  provider: string;
  description: string;
}

export interface ParallelSearchModeOption {
  id: WebSearchMode;
  label: string;
  badge: string;
  description: string;
}

export const OPENROUTER_FREE_MODEL_ID = "openrouter/free";

export const PARALLEL_WEB_SEARCH_MODE_OPTIONS: readonly ParallelSearchModeOption[] =
  [
    {
      id: "turbo",
      label: "Turbo",
      badge: "Fastest",
      description: "Ultra-fast retrieval for real-time news & lookups",
    },
    {
      id: "fast",
      label: "Fast",
      badge: "Default",
      description: "Balanced quality and speed (~1s search target)",
    },
    {
      id: "basic",
      label: "Basic",
      badge: "Keyword",
      description: "Low-latency keyword search across web sources",
    },
    {
      id: "advanced",
      label: "Advanced",
      badge: "Deep",
      description: "Deep retrieval with thorough excerpt compression",
    },
  ];

export function getWebSearchModeLabel(mode?: WebSearchMode | null): string {
  return (
    PARALLEL_WEB_SEARCH_MODE_OPTIONS.find((item) => item.id === mode)?.label ??
    "Fast"
  );
}

export const ARENA_MODEL_OPTIONS: readonly ArenaModelOption[] = [
  {
    id: "google/gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash Lite",
    provider: "Google",
    description: "Ultra-fast multimodal model tuned for low-latency reasoning",
  },
  {
    id: "openai/gpt-4o-mini",
    label: "GPT-4o Mini",
    provider: "OpenAI",
    description: "Balanced reasoning, coding precision, and structured outputs",
  },
  {
    id: "deepseek/deepseek-v4.1-flash",
    label: "DeepSeek V4.1 Flash",
    provider: "DeepSeek",
    description: "Fast technical synthesis and step-by-step analysis",
  },
  {
    id: "anthropic/claude-3.5-haiku",
    label: "Claude 3.5 Haiku",
    provider: "Anthropic",
    description: "Concise prose and reliable code generation",
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    label: "Llama 3.3 70B",
    provider: "Meta",
    description: "Open-weights general reasoning and explanation",
  },
  {
    id: "openrouter/free",
    label: "OpenRouter Free",
    provider: "OpenRouter",
    description: "Auto-routed free-tier model endpoint",
  },
];

export const DEFAULT_ARENA_SELECTED_MODELS: [string, string, string] = [
  "google/gemini-2.5-flash-lite",
  "openai/gpt-4o-mini",
  "deepseek/deepseek-v4.1-flash",
];

export const DEFAULT_ARENA_JUDGE_MODEL = "openai/gpt-4o-mini";

export const CLOUDFLARE_FLUX_MODEL_ID = "@cf/black-forest-labs/flux-1-schnell";

export function getArenaModelLabel(modelId: string): string {
  if (modelId === CLOUDFLARE_FLUX_MODEL_ID) {
    return "FLUX.1 schnell";
  }
  return (
    ARENA_MODEL_OPTIONS.find((item) => item.id === modelId)?.label ?? modelId
  );
}

export function getNextArenaModelId(currentModelId: string): string | null {
  if (ARENA_MODEL_OPTIONS.length === 0) return null;
  const currentIdx = ARENA_MODEL_OPTIONS.findIndex(
    (opt) => opt.id === currentModelId,
  );
  return (
    ARENA_MODEL_OPTIONS[(currentIdx + 1) % ARENA_MODEL_OPTIONS.length]?.id ??
    null
  );
}
