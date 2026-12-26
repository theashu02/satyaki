import { generateText, type LanguageModel } from "ai";
import { DEFAULT_CHAT_MODEL, getModel } from "../openrouter/index.js";
import { PROMPT_REFINER_PRESETS, type PromptRefinerPreset } from "./presets.js";

export { PROMPT_REFINER_PRESETS, type PromptRefinerPreset } from "./presets.js";

export interface RefinePromptInput {
  prompt: string;
  preset?: PromptRefinerPreset;
  context?: string;
  model?: LanguageModel;
  abortSignal?: AbortSignal;
}

function normalizeText(text: string): string {
  return text
    .trim()
    .replace(/^```[\w-]*\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function refinePrompt({
  prompt,
  preset = "general",
  context,
  model,
  abortSignal,
}: RefinePromptInput): Promise<string> {
  abortSignal?.throwIfAborted();
  const trimmed = prompt.trim();
  if (!trimmed) return "";

  const signal = abortSignal
    ? AbortSignal.any([abortSignal, AbortSignal.timeout(10_000)])
    : AbortSignal.timeout(10_000);

  try {
    const { text } = await generateText({
      model: model ?? getModel(DEFAULT_CHAT_MODEL, { disableReasoning: true }),
      system: PROMPT_REFINER_PRESETS[preset],
      prompt: context?.trim() ? `${trimmed}\n\nContext:\n${context.trim()}` : trimmed,
      maxOutputTokens: 512,
      abortSignal: signal,
    });
    return normalizeText(text) || trimmed;
  } catch (error) {
    if (abortSignal?.aborted) throw error;
    return trimmed;
  }
}
