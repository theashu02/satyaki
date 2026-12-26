import { generateImage } from "ai";
import type { CloudflareImageModelId } from "agents/models/ai-sdk";
import type { ImageAspectRatio } from "@satyaki/types";
import { getEnv } from "../../common/config/env.js";
import { getCloudflareAI } from "./cloudflare-provider.js";

export const FLUX_2_MODEL_ID = "@cf/black-forest-labs/flux-2-klein-4b";

const DEFAULT_TIMEOUT_MS = 60_000;

const ASPECT_RATIO_SIZES: Record<ImageAspectRatio, `${number}x${number}`> = {
  "1:1": "1024x1024",
  "16:9": "1280x720",
  "9:16": "720x1280",
  "4:3": "1152x864",
  "3:4": "864x1152",
};

export interface DetectedImageFormat {
  contentType: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
}

export interface RunFlux2Options {
  referenceImage?: Uint8Array | ArrayBuffer;
  referenceContentType?: string;
  aspectRatio?: ImageAspectRatio;
  model?: string;
  timeoutMs?: number;
  abortSignal?: AbortSignal;
}

export interface Flux2Result {
  buffer: Buffer;
  contentType: DetectedImageFormat["contentType"];
  ext: DetectedImageFormat["ext"];
}

export function detectImageContentType(buffer: Buffer): DetectedImageFormat {
  if (
    buffer.byteLength >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { contentType: "image/png", ext: "png" };
  }
  if (
    buffer.byteLength >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { contentType: "image/webp", ext: "webp" };
  }
  return { contentType: "image/jpeg", ext: "jpg" };
}

export async function runFlux2(
  prompt: string,
  options?: RunFlux2Options,
): Promise<Flux2Result> {
  const text = prompt.trim();
  if (!text) throw new Error("Image prompt must not be empty.");

  const modelId = (options?.model?.trim() ||
    getEnv("CLOUDFLARE_FLUX_MODEL", FLUX_2_MODEL_ID)) as CloudflareImageModelId;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const abortSignal = options?.abortSignal
    ? AbortSignal.any([options.abortSignal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const reference = options?.referenceImage;
  const referenceBytes =
    reference instanceof ArrayBuffer ? new Uint8Array(reference) : reference;

  const { image } = await generateImage({
    model: getCloudflareAI().image(modelId),
    prompt: referenceBytes ? { text, images: [referenceBytes] } : text,
    size: ASPECT_RATIO_SIZES[options?.aspectRatio ?? "1:1"],
    maxRetries: 1,
    abortSignal,
  });

  const buffer = Buffer.from(image.uint8Array);
  const { contentType, ext } = detectImageContentType(buffer);
  return { buffer, contentType, ext };
}
