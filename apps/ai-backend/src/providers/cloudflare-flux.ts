import { env, requireEnvKey } from "../config/env";
import { withLogging } from "../logger";
import {
  detectImageFormat,
  IMAGE_ASPECT_RATIOS,
  type DetectedImageFormat,
  type ImageAspectRatio,
} from "./s3";

export { IMAGE_ASPECT_RATIOS, type ImageAspectRatio };

const DIMENSIONS = {
  "1:1": [1024, 1024],
  "16:9": [1280, 720],
  "9:16": [720, 1280],
  "4:3": [1152, 864],
  "3:4": [864, 1152],
} as const satisfies Record<ImageAspectRatio, readonly [number, number]>;

const ORIGIN = "https://api.cloudflare.com";

export interface FluxGenerateOptions {
  prompt: string;
  aspectRatio?: ImageAspectRatio;
  referenceImage?: Uint8Array;
  referenceContentType?: string;
  signal?: AbortSignal;
}

export interface FluxGenerateOutput {
  bytes: Uint8Array;
  format: DetectedImageFormat;
}

export function warmupCloudflareFlux() {
  if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN) {
    void fetch(ORIGIN, { method: "HEAD" }).catch(() => {});
  }
}

export function formatFluxError(
  error: unknown,
  fallback = "Image generation failed",
) {
  return error instanceof Error && error.message.startsWith("Cloudflare AI")
    ? error.message
    : fallback;
}

export const runFluxImage = withLogging(
  "provider.flux",
  async ({
    prompt,
    aspectRatio = "4:3",
    referenceImage,
    referenceContentType = "image/png",
    signal,
  }: FluxGenerateOptions): Promise<FluxGenerateOutput> => {
    const accountId = requireEnvKey("CLOUDFLARE_ACCOUNT_ID");
    const token = requireEnvKey("CLOUDFLARE_API_TOKEN");
    const [width, height] = DIMENSIONS[aspectRatio];

    const body = new FormData();
    body.set("prompt", prompt);
    body.set("width", String(width));
    body.set("height", String(height));

    if (referenceImage) {
      body.set(
        "input_image_0",
        new Blob([referenceImage as BlobPart], {
          type: referenceContentType,
        }),
        "reference",
      );
    }

    const timeout = AbortSignal.timeout(30_000);

    const response = await fetch(
      `${ORIGIN}/client/v4/accounts/${accountId}/ai/run/${env.CLOUDFLARE_FLUX_MODEL}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      },
    );

    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Cloudflare AI failed (HTTP ${response.status})`);
    }

    let bytes: Uint8Array;

    if (response.headers.get("content-type")?.includes("application/json")) {
      const { result } = (await response.json()) as {
        result?: { image?: string };
      };

      if (!result?.image) {
        throw new Error("Cloudflare AI returned an empty image");
      }

      bytes = Buffer.from(result.image, "base64");
    } else {
      bytes = await response.bytes();
    }

    const format = detectImageFormat(bytes);

    if (!format) {
      throw new Error("Cloudflare AI returned an invalid image");
    }

    return { bytes, format };
  },
  ({ referenceImage, aspectRatio }) => ({
    mode: referenceImage ? "edit" : "generate",
    aspectRatio: aspectRatio ?? "1:1",
  }),
);
