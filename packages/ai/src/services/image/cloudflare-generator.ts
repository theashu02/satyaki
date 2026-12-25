import {
  createLinkedTimeoutSignal,
  sleepAbortable,
} from "../../common/async/linked-timeout.js";
import type { AbortOptions } from "../../common/types/abort-options.js";
import { FLUX_MODEL_ID } from "./prompts.js";

const DATA_IMAGE_PREFIX_RE = /^data:image\/[a-zA-Z0-9.+-]+;base64,/;

const CLOUDFLARE_IMAGE_TIMEOUT_MS = 60_000;
const MAX_TRANSIENT_RETRIES = 1;
const RETRY_BASE_DELAY_MS = 450;

export interface CloudflareGenerateImageOptions extends AbortOptions {
  seed?: number;
  timeoutMs?: number;
}

export interface DetectedImageFormat {
  contentType: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
}

interface CloudflareImageResponse {
  success: boolean;
  result?: {
    image?: string;
  };
  errors?: Array<{
    message?: string;
  }>;
}

export function detectImageContentType(buffer: Buffer): DetectedImageFormat {
  if (
    buffer.byteLength >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { contentType: "image/png", ext: "png" };
  }

  if (
    buffer.byteLength >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { contentType: "image/webp", ext: "webp" };
  }

  return { contentType: "image/jpeg", ext: "jpg" };
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

export async function generateImageWithCloudflare(
  prompt: string,
  steps = 4,
  options?: CloudflareGenerateImageOptions,
): Promise<{ buffer: Buffer; contentType: DetectedImageFormat["contentType"] }> {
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

  const requestBody: { prompt: string; steps: number; seed?: number } = {
    prompt: normalizedPrompt,
    steps: normalizedSteps,
  };
  if (
    typeof options?.seed === "number" &&
    Number.isInteger(options.seed) &&
    options.seed >= 0
  ) {
    requestBody.seed = options.seed;
  }

  const endpoint =
    "https://api.cloudflare.com/client/v4/accounts/" +
    encodeURIComponent(accountId) +
    "/ai/run/" +
    FLUX_MODEL_ID;
  const serializedBody = JSON.stringify(requestBody);
  const attemptTimeoutMs =
    typeof options?.timeoutMs === "number" &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : CLOUDFLARE_IMAGE_TIMEOUT_MS;
  const parentSignal = options?.abortSignal;
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt += 1) {
    if (parentSignal?.aborted) {
      throw parentSignal.reason ?? new DOMException("Aborted", "AbortError");
    }

    const { signal, cleanup } = createLinkedTimeoutSignal(
      attemptTimeoutMs,
      parentSignal,
      "Image operation timed out.",
    );

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiToken,
          "Content-Type": "application/json",
        },
        body: serializedBody,
        signal,
      });

      if (response.status === 429) {
        await response.body?.cancel();
        throw new Error(
          "Daily free Cloudflare Workers AI quota reached. Resets at 00:00 UTC.",
        );
      }

      if (isRetryableStatus(response.status) && attempt < MAX_TRANSIENT_RETRIES) {
        await response.body?.cancel();
        cleanup();
        await sleepAbortable(RETRY_BASE_DELAY_MS * 2 ** attempt, parentSignal);
        continue;
      }

      const parsed: CloudflareImageResponse | null = await response
        .json()
        .catch((error) => {
          signal.throwIfAborted();
          if (!(error instanceof SyntaxError)) throw error;
          return null;
        });

      if (!response.ok || !parsed?.success) {
        const apiError =
          parsed?.errors
            ?.map((e) => e.message)
            .filter(Boolean)
            .join("; ") ||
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

      const base64Data = rawImage.startsWith("data:")
        ? rawImage.replace(DATA_IMAGE_PREFIX_RE, "")
        : rawImage;
      const buffer = Buffer.from(base64Data, "base64");
      if (buffer.byteLength === 0) {
        throw new Error(
          "Decoded image buffer from Cloudflare Workers AI is empty.",
        );
      }

      const { contentType } = detectImageContentType(buffer);
      return { buffer, contentType };
    } catch (error) {
      lastError = error;
      if (parentSignal?.aborted) {
        throw error;
      }
      const isAttemptTimeout =
        signal.aborted &&
        (signal.reason instanceof DOMException
          ? signal.reason.name === "TimeoutError"
          : true);
      const isRetryableError = isAttemptTimeout || error instanceof TypeError;
      if (!isRetryableError || attempt >= MAX_TRANSIENT_RETRIES) {
        if (isAttemptTimeout && signal.reason instanceof Error) {
          throw signal.reason;
        }
        throw error;
      }
      cleanup();
      await sleepAbortable(RETRY_BASE_DELAY_MS * 2 ** attempt, parentSignal);
    } finally {
      cleanup();
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Cloudflare Workers AI request failed.");
}
