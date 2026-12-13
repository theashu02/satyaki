import { generateText } from "ai";
import { createLinkedTimeoutSignal } from "../../common/async/linked-timeout.js";
import { sanitizeProviderError } from "../../common/errors/sanitize-provider-error.js";
import type { AbortOptions } from "../../common/types/abort-options.js";
import {
  getImageRefinerModelId,
  getOpenRouter,
} from "../openrouter/index.js";
import { IMAGE_REFINER_SYSTEM_PROMPT } from "./prompts.js";

const REFINER_TIMEOUT_MS = 15_000;

function normalizeRefinedPrompt(text: string): string {
  return text
    .trim()
    .replace(/^```[\w-]*\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/^["'\x60]+|\x60+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Expands a raw user prompt into a descriptive FLUX text-to-image prompt via OpenRouter.
 * Falls back to rawPrompt if the LLM request fails or returns empty text.
 */
export async function refineImagePrompt(
  rawPrompt: string,
  options?: AbortOptions,
): Promise<string> {
  const trimmed = rawPrompt.trim();
  if (!trimmed) {
    return rawPrompt;
  }

  const { signal, cleanup } = createLinkedTimeoutSignal(
    REFINER_TIMEOUT_MS,
    options?.abortSignal,
    "Image operation timed out.",
  );

  try {
    const model = getOpenRouter().chat(getImageRefinerModelId(), {
      reasoning: { enabled: false, exclude: true, effort: "minimal" },
    });
    const { text } = await generateText({
      model,
      system: IMAGE_REFINER_SYSTEM_PROMPT,
      prompt: trimmed,
      maxOutputTokens: 1200,
      abortSignal: signal,
    });

    const normalized = normalizeRefinedPrompt(text);
    if (!normalized) {
      console.warn(
        "[packages/ai] refineImagePrompt returned empty output; falling back to raw prompt.",
      );
      return trimmed;
    }

    return normalized;
  } catch (error) {
    if (options?.abortSignal?.aborted) {
      throw error;
    }
    console.warn(
      "[packages/ai] refineImagePrompt failed (" +
        sanitizeProviderError(error) +
        "); falling back to raw prompt.",
    );
    return trimmed;
  } finally {
    cleanup();
  }
}
