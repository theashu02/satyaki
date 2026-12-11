import { generateText } from "ai";
import { getImageRefinerModelId, getOpenRouter } from "./registry.js";

const REFINER_TIMEOUT_MS = 15_000;
const CLOUDFLARE_IMAGE_TIMEOUT_MS = 30_000;
const FLUX_MODEL_ID = "@cf/black-forest-labs/flux-1-schnell";

const IMAGE_REFINER_SYSTEM_PROMPT = `Rewrite the user's raw request into a single vivid, concise visual prompt optimized for a FLUX text-to-image model.
Include concrete subject details, composition and camera framing, lighting, artistic medium or photography style, color palette, and mood.
Keep the output under 120 words.
Return ONLY the refined prompt text as a single paragraph with no surrounding quotation marks, no preamble, and no markdown.`;

interface CloudflareImageResponse {
  success: boolean;
  result?: {
    image?: string;
  };
  errors?: Array<{
    message?: string;
  }>;
}

function createLinkedTimeoutSignal(
  timeoutMs: number,
  parentSignal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  if (parentSignal?.aborted) {
    controller.abort(parentSignal.reason);
    return { signal: controller.signal, cleanup: () => {} };
  }

  const onParentAbort = () => controller.abort(parentSignal?.reason);
  parentSignal?.addEventListener("abort", onParentAbort, { once: true });

  const timer = setTimeout(() => {
    controller.abort(
      new DOMException("Image operation timed out.", "TimeoutError"),
    );
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener("abort", onParentAbort);
    },
  };
}

export function sanitizeProviderError(error: unknown, fallback = "Unknown error"): string {
  const message =
    error instanceof Error && error.message.trim()
      ? error.message.trim()
      : fallback;
  return message
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/(x-api-key\s*[:=]\s*)[^\s,;]+/gi, "$1[redacted]")
    .replace(/([?&](?:api_key|key|token)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/(?:sk|cfut)_[a-zA-Z0-9_-]{6,}/g, "[redacted]")
    .replace(/sk-[a-zA-Z0-9_-]{6,}/g, "[redacted]");
}

function normalizeRefinedPrompt(text: string): string {
  return text
    .trim()
    .replace(/^```[\w-]*\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Expands a raw user prompt into a descriptive FLUX text-to-image prompt via OpenRouter.
 * Falls back to `rawPrompt` if the LLM request fails or returns empty text.
 */
export async function refineImagePrompt(
  rawPrompt: string,
  options?: { abortSignal?: AbortSignal },
): Promise<string> {
  const trimmed = rawPrompt.trim();
  if (!trimmed) {
    return rawPrompt;
  }

  const { signal, cleanup } = createLinkedTimeoutSignal(
    REFINER_TIMEOUT_MS,
    options?.abortSignal,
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
      `[packages/ai] refineImagePrompt failed (${sanitizeProviderError(error)}); falling back to raw prompt.`,
    );
    return trimmed;
  } finally {
    cleanup();
  }
}

/**
 * Calls Cloudflare Workers AI FLUX.1 schnell and decodes the generated Base64 JPEG.
 */
export async function generateImageWithCloudflare(
  prompt: string,
  steps = 4,
  options?: { abortSignal?: AbortSignal },
): Promise<{ buffer: Buffer; contentType: "image/jpeg" }> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId || !apiToken) {
    throw new Error(
      "Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN environment variable.",
    );
  }

  const normalizedPrompt = prompt.trim();
  if (!normalizedPrompt) {
    throw new Error("Image prompt must not be empty.");
  }

  const normalizedSteps = Number.isFinite(steps)
    ? Math.min(8, Math.max(1, Math.trunc(steps)))
    : 4;

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${FLUX_MODEL_ID}`;
  const { signal, cleanup } = createLinkedTimeoutSignal(
    CLOUDFLARE_IMAGE_TIMEOUT_MS,
    options?.abortSignal,
  );

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: normalizedPrompt,
        steps: normalizedSteps,
      }),
      signal,
    });

    if (response.status === 429) {
      throw new Error(
        "Daily free Cloudflare Workers AI quota reached. Resets at 00:00 UTC.",
      );
    }

    const rawBody = await response.text();
    let parsed: CloudflareImageResponse | null = null;
    if (rawBody) {
      try {
        parsed = JSON.parse(rawBody) as CloudflareImageResponse;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok || !parsed?.success) {
      const apiError =
        parsed?.errors?.map((e) => e.message).filter(Boolean).join("; ") ||
        `Cloudflare Workers AI request failed with status ${response.status}.`;
      throw new Error(apiError);
    }

    const rawImage = parsed.result?.image?.trim();
    if (!rawImage) {
      throw new Error(
        "Cloudflare Workers AI returned an empty image payload.",
      );
    }

    const base64Data = rawImage.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");
    if (buffer.byteLength === 0) {
      throw new Error("Decoded image buffer from Cloudflare Workers AI is empty.");
    }

    return {
      buffer,
      contentType: "image/jpeg",
    };
  } finally {
    cleanup();
  }
}
