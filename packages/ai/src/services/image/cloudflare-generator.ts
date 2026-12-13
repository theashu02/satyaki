import { createLinkedTimeoutSignal } from "../../common/async/linked-timeout.js";
import type { AbortOptions } from "../../common/types/abort-options.js";
import { FLUX_MODEL_ID } from "./prompts.js";

const CLOUDFLARE_IMAGE_TIMEOUT_MS = 30_000;

interface CloudflareImageResponse {
  success: boolean;
  result?: {
    image?: string;
  };
  errors?: Array<{
    message?: string;
  }>;
}

/* Calls Cloudflare Workers AI FLUX.1 schnell and decodes the generated Base64 JPEG. */
export async function generateImageWithCloudflare(
  prompt: string,
  steps = 4,
  options?: AbortOptions,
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

  const endpoint =
    "https://api.cloudflare.com/client/v4/accounts/" +
    encodeURIComponent(accountId) +
    "/ai/run/" +
    FLUX_MODEL_ID;
  const { signal, cleanup } = createLinkedTimeoutSignal(
    CLOUDFLARE_IMAGE_TIMEOUT_MS,
    options?.abortSignal,
    "Image operation timed out.",
  );

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiToken,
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
        "Cloudflare Workers AI request failed with status " +
          response.status +
          ".";
      throw new Error(apiError);
    }

    const rawImage = parsed.result?.image?.trim();
    if (!rawImage) {
      throw new Error(
        "Cloudflare Workers AI returned an empty image payload.",
      );
    }

    const base64Data = rawImage.replace(
      /^data:image\/[a-zA-Z0-9.+-]+;base64,/,
      "",
    );
    const buffer = Buffer.from(base64Data, "base64");
    if (buffer.byteLength === 0) {
      throw new Error(
        "Decoded image buffer from Cloudflare Workers AI is empty.",
      );
    }

    return {
      buffer,
      contentType: "image/jpeg",
    };
  } finally {
    cleanup();
  }
}
