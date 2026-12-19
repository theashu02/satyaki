import { generateText } from "ai";
import type { ImageAspectRatio } from "@satyaki/types";
import { createLinkedTimeoutSignal } from "../../common/async/linked-timeout.js";
import { sanitizeProviderError } from "../../common/errors/sanitize-provider-error.js";
import type { AbortOptions } from "../../common/types/abort-options.js";
import { getImageRefinerModelId, getModel } from "../openrouter/index.js";
import { IMAGE_REFINER_SYSTEM_PROMPT } from "./prompts.js";

const REFINER_TIMEOUT_MS = 15_000;

const ASPECT_RATIO_FRAMING_HINTS: Record<ImageAspectRatio, string> = {
  "1:1": "balanced square 1:1 composition",
  "16:9": "wide horizontal 16:9 cinematic composition with breathing room on the sides",
  "9:16": "tall vertical 9:16 portrait composition framed top to bottom",
  "4:3": "classic 4:3 horizontal editorial composition",
  "3:4": "vertical 3:4 poster composition with strong central subject framing",
};

export interface RefineImagePromptOptions extends AbortOptions {
  aspectRatio?: ImageAspectRatio;
}

function normalizeRefinedPrompt(text: string): string {
  return text
    .trim()
    .replace(/^```[\w-]*\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/^["'\x60]+|["'\x60]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function refineImagePrompt(
  rawPrompt: string,
  options?: RefineImagePromptOptions,
): Promise<string> {
  const trimmed = rawPrompt.trim();
  if (!trimmed) {
    return rawPrompt;
  }

  const framingHint = options?.aspectRatio
    ? ASPECT_RATIO_FRAMING_HINTS[options.aspectRatio]
    : undefined;
  const promptForRefiner = framingHint
    ? `${trimmed}\n\nTarget framing: ${framingHint}.`
    : trimmed;

  const { signal, cleanup } = createLinkedTimeoutSignal(
    REFINER_TIMEOUT_MS,
    options?.abortSignal,
    "Image operation timed out.",
  );

  try {
    const model = getModel(getImageRefinerModelId(), {
      disableReasoning: true,
    });
    const { text } = await generateText({
      model,
      system: IMAGE_REFINER_SYSTEM_PROMPT,
      prompt: promptForRefiner,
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
