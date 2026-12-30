import { generateText } from "ai";
import { PROMPT_REFINER_PRESETS, type PromptRefinerPreset } from "../config/descriptions";
import { getFastModel } from "../llm";
import { withLogging } from "../logger";

const FENCE_START_RE = /^```[\w-]*\s*/i;
const WHITESPACE_RE = /\s+/g;
const REFINE_TIMEOUT_MS = 7_000;

function isQuoteChar(code: number): boolean {
  return code === 0x22 || code === 0x27 || code === 0x60;
}

export function cleanRefinedText(raw: string): string {
  let text = raw.trim().replace(FENCE_START_RE, "");
  if (text.endsWith("```")) text = text.slice(0, -3).trimEnd();

  let start = 0;
  let end = text.length;
  while (start < end && isQuoteChar(text.charCodeAt(start))) start++;
  while (end > start && isQuoteChar(text.charCodeAt(end - 1))) end--;

  return text.slice(start, end).replace(WHITESPACE_RE, " ").trim();
}

export interface RefinePromptOptions {
  prompt: string;
  preset: PromptRefinerPreset;
  context?: string;
  signal?: AbortSignal;
}

export const refinePrompt = withLogging(
  "llm.refinePrompt",
  async ({ prompt, preset, context, signal }: RefinePromptOptions): Promise<string> => {
    signal?.throwIfAborted();
    const trimmed = prompt.trim();
    if (!trimmed) return "";

    const trimmedCtx = context?.trim();
    const timeout = AbortSignal.timeout(REFINE_TIMEOUT_MS);

    try {
      const { text } = await generateText({
        model: getFastModel({
          reasoning: { enabled: false, exclude: true, effort: "minimal" },
        }),
        system: PROMPT_REFINER_PRESETS[preset],
        prompt: trimmedCtx
          ? `User edit request: ${trimmed}\n\nReference image description: ${trimmedCtx}`
          : trimmed,
        temperature: 0.3,
        maxOutputTokens: 260,
        abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });

      return cleanRefinedText(text) || trimmed;
    } catch (error) {
      if (signal?.aborted) throw error;
      return trimmed;
    }
  },
  ({ preset }) => ({ preset }),
);
