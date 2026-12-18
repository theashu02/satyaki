import {
  generateImageWithCloudflare,
  refineImagePrompt,
  sanitizeProviderError,
  type ImageStreamEvent,
} from "@satyaki/ai";
import { uploadGeneratedImage } from "./storage.js";

export interface ImagesRouteDeps {
  refinePrompt: typeof refineImagePrompt;
  generateImage: typeof generateImageWithCloudflare;
  uploadImage: typeof uploadGeneratedImage;
}

const DEFAULT_IMAGES_ROUTE_DEPS: ImagesRouteDeps = {
  refinePrompt: refineImagePrompt,
  generateImage: generateImageWithCloudflare,
  uploadImage: uploadGeneratedImage,
};

export function resolveImagesDependencies(
  deps: Partial<ImagesRouteDeps>,
): ImagesRouteDeps {
  return { ...DEFAULT_IMAGES_ROUTE_DEPS, ...deps };
}

export async function* streamImageEvents(params: {
  prompt: string;
  steps: number;
  requestSignal: AbortSignal;
  deps: ImagesRouteDeps;
}): AsyncGenerator<ImageStreamEvent> {
  const { prompt, steps, requestSignal, deps } = params;
  const id = crypto.randomUUID();
  if (requestSignal.aborted) return;

  try {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      yield { stage: "error", id, message: "Prompt must not be empty." };
      return;
    }

    yield { stage: "refining", id };
    const refinedPrompt = await deps.refinePrompt(trimmedPrompt, {
      abortSignal: requestSignal,
    });
    if (requestSignal.aborted) return;

    yield { stage: "generating", id, refinedPrompt };
    const { buffer, contentType } = await deps.generateImage(
      refinedPrompt,
      steps,
      { abortSignal: requestSignal },
    );
    if (requestSignal.aborted) return;

    yield { stage: "uploading", id };
    if (requestSignal.aborted) return;
    const key = `generations/${id}.jpg`;
    const imageUrl = await deps.uploadImage(buffer, key, contentType);
    if (requestSignal.aborted) return;

    yield {
      stage: "complete",
      id,
      imageUrl,
      key,
      originalPrompt: prompt,
      refinedPrompt,
    };
  } catch (error) {
    if (!requestSignal.aborted) {
      yield {
        stage: "error",
        id,
        message: sanitizeProviderError(
          error,
          "Unexpected error during image generation.",
        ),
      };
    }
  }
}
