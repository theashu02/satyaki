import {
  generateImageWithCloudflare,
  refineImagePrompt,
  sanitizeProviderError,
  type ImageStreamEvent,
} from "@satyaki/ai";
import { Elysia, sse, t } from "elysia";
import { uploadGeneratedImage } from "../lib/storage.js";

export const GenerateImageBodySchema = t.Object({
  prompt: t.String({ minLength: 1, maxLength: 2000 }),
  steps: t.Optional(t.Integer({ minimum: 1, maximum: 8 })),
});

export interface ImagesRouteDeps {
  refinePrompt: (
    rawPrompt: string,
    options?: { abortSignal?: AbortSignal },
  ) => Promise<string>;
  generateImage: (
    prompt: string,
    steps?: number,
    options?: { abortSignal?: AbortSignal },
  ) => Promise<{ buffer: Buffer; contentType: "image/jpeg" }>;
  uploadImage: (
    buffer: Buffer,
    key: string,
    contentType?: string,
  ) => Promise<string>;
}

const DEFAULT_IMAGES_ROUTE_DEPS: ImagesRouteDeps = {
  refinePrompt: refineImagePrompt,
  generateImage: generateImageWithCloudflare,
  uploadImage: uploadGeneratedImage,
};

async function* streamImageEvents(params: {
  prompt: string;
  steps: number;
  requestSignal: AbortSignal;
  deps: ImagesRouteDeps;
}): AsyncGenerator<ImageStreamEvent> {
  const { prompt, steps, requestSignal, deps } = params;
  const id = crypto.randomUUID();
  const abortController = new AbortController();

  const onRequestAbort = () => {
    abortController.abort(requestSignal.reason);
  };

  if (requestSignal.aborted) {
    abortController.abort(requestSignal.reason);
  } else {
    requestSignal.addEventListener("abort", onRequestAbort, { once: true });
  }

  try {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      yield {
        stage: "error",
        id,
        message: "Prompt must not be empty.",
      };
      return;
    }

    yield { stage: "refining", id };

    const refinedPrompt = await deps.refinePrompt(trimmedPrompt, {
      abortSignal: abortController.signal,
    });
    if (abortController.signal.aborted) return;

    yield {
      stage: "generating",
      id,
      refinedPrompt,
    };

    const { buffer, contentType } = await deps.generateImage(
      refinedPrompt,
      steps,
      { abortSignal: abortController.signal },
    );
    if (abortController.signal.aborted) return;

    yield { stage: "uploading", id };

    const key = `generations/${id}.jpg`;
    const imageUrl = await deps.uploadImage(buffer, key, contentType);
    if (abortController.signal.aborted) return;

    yield {
      stage: "complete",
      id,
      imageUrl,
      key,
      originalPrompt: prompt,
      refinedPrompt,
    };
  } catch (error) {
    if (!abortController.signal.aborted) {
      yield {
        stage: "error",
        id,
        message: sanitizeProviderError(
          error,
          "Unexpected error during image generation.",
        ),
      };
    }
  } finally {
    abortController.abort();
    requestSignal.removeEventListener("abort", onRequestAbort);
  }
}

export function createImagesRoutes(deps: Partial<ImagesRouteDeps> = {}) {
  const resolvedDeps: ImagesRouteDeps = {
    ...DEFAULT_IMAGES_ROUTE_DEPS,
    ...deps,
  };

  return new Elysia({
    name: "module:images",
    prefix: "/images",
  }).post(
    "/generate",
    async function* ({ body, request }) {
      for await (const event of streamImageEvents({
        prompt: body.prompt,
        steps: body.steps ?? 4,
        requestSignal: request.signal,
        deps: resolvedDeps,
      })) {
        yield sse({ data: event });
      }
    },
    {
      body: GenerateImageBodySchema,
    },
  );
}

export const imagesRoutes = createImagesRoutes();
