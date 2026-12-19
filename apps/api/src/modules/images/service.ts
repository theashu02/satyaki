import {
  detectImageContentType,
  generateImageWithCloudflare,
  refineImagePrompt,
  sanitizeProviderError,
  type GeneratedImageRecord,
  type ImageAspectRatio,
  type ImageStreamEvent,
} from "@satyaki/ai";
import {
  createMemoryImageCatalog,
  getDefaultImageCatalog,
  type ImageCatalogStore,
} from "./catalog.js";
import { deleteGeneratedImage, readGeneratedImage, uploadGeneratedImage } from "./storage.js";

const MAX_CONCURRENT_GENERATIONS = 4;

export interface ImagesRouteDeps {
  refinePrompt: typeof refineImagePrompt;
  generateImage: typeof generateImageWithCloudflare;
  uploadImage: typeof uploadGeneratedImage;
  readImage: typeof readGeneratedImage;
  deleteImage: typeof deleteGeneratedImage;
  catalog: ImageCatalogStore;
  maxConcurrency: number;
  sessionSecret?: string | null;
}

const DEFAULT_IMAGES_ROUTE_DEPS: Omit<ImagesRouteDeps, "catalog"> = {
  refinePrompt: refineImagePrompt,
  generateImage: generateImageWithCloudflare,
  uploadImage: uploadGeneratedImage,
  readImage: readGeneratedImage,
  deleteImage: deleteGeneratedImage,
  maxConcurrency: MAX_CONCURRENT_GENERATIONS,
};

export function resolveImagesDependencies(deps: Partial<ImagesRouteDeps>): ImagesRouteDeps {
  const catalog =
    deps.catalog ??
    (deps.uploadImage && deps.uploadImage !== DEFAULT_IMAGES_ROUTE_DEPS.uploadImage
      ? createMemoryImageCatalog()
      : getDefaultImageCatalog());
  return {
    ...DEFAULT_IMAGES_ROUTE_DEPS,
    ...deps,
    catalog,
  };
}

export function createConcurrencySemaphore(maxConcurrency: number) {
  let activeCount = 0;
  const waiters: Array<{
    resolve: (release: () => void) => void;
    reject: (error: unknown) => void;
    cleanup: () => void;
  }> = [];

  const createReleaser = () => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      activeCount = Math.max(0, activeCount - 1);
      while (waiters.length > 0 && activeCount < maxConcurrency) {
        const next = waiters.shift();
        if (!next) break;
        next.cleanup();
        activeCount += 1;
        next.resolve(createReleaser());
      }
    };
  };

  return async function acquire(signal: AbortSignal): Promise<() => void> {
    if (signal.aborted) {
      throw signal.reason ?? new DOMException("Aborted", "AbortError");
    }
    if (activeCount < maxConcurrency) {
      activeCount += 1;
      return createReleaser();
    }

    return new Promise<() => void>((resolve, reject) => {
      const onAbort = () => {
        const idx = waiters.indexOf(entry);
        if (idx !== -1) {
          waiters.splice(idx, 1);
        }
        cleanup();
        reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      };
      const cleanup = () => {
        signal.removeEventListener("abort", onAbort);
      };
      const entry = { resolve, reject, cleanup };
      signal.addEventListener("abort", onAbort, { once: true });
      waiters.push(entry);
    });
  };
}

export async function* streamImageEvents(params: {
  ownerId: string;
  prompt: string;
  steps: number;
  aspectRatio?: ImageAspectRatio;
  seed?: number;
  sourceImageName?: string;
  requestSignal: AbortSignal;
  deps: ImagesRouteDeps;
  acquireSlot?: (signal: AbortSignal) => Promise<() => void>;
}): AsyncGenerator<ImageStreamEvent> {
  const {
    ownerId,
    prompt,
    steps,
    aspectRatio = "1:1",
    seed,
    requestSignal,
    deps,
    acquireSlot,
  } = params;
  const id = crypto.randomUUID();
  if (requestSignal.aborted) return;

  let releaseSlot: (() => void) | undefined;

  try {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      yield { stage: "error", id, message: "Prompt must not be empty." };
      return;
    }

    if (acquireSlot) {
      releaseSlot = await acquireSlot(requestSignal);
      if (requestSignal.aborted) return;
    }

    yield { stage: "refining", id };
    const refinedPrompt = await deps.refinePrompt(trimmedPrompt, {
      abortSignal: requestSignal,
      aspectRatio,
    });
    if (requestSignal.aborted) return;

    yield { stage: "generating", id, refinedPrompt };
    const { buffer, contentType } = await deps.generateImage(refinedPrompt, steps, {
      abortSignal: requestSignal,
      seed,
    });
    if (requestSignal.aborted) return;

    yield { stage: "uploading", id };
    if (requestSignal.aborted) return;
    const detected = detectImageContentType(buffer);
    const resolvedContentType =
      contentType && contentType !== "image/jpeg" ? contentType : detected.contentType;
    const ext =
      resolvedContentType === "image/png"
        ? "png"
        : resolvedContentType === "image/webp"
          ? "webp"
          : "jpg";
    const key = `generations/${id}.${ext}`;
    const imageUrl = await deps.uploadImage(buffer, key, resolvedContentType);
    if (requestSignal.aborted) return;

    const createdAt = Date.now();
    const record: GeneratedImageRecord = {
      id,
      key,
      imageUrl,
      originalPrompt: prompt,
      refinedPrompt,
      aspectRatio,
      steps,
      ...(typeof seed === "number" ? { seed } : {}),
      contentType: resolvedContentType,
      createdAt,
    };

    try {
      await deps.catalog.upsert(ownerId, record);
    } catch (error) {
      await deps.deleteImage(key).catch(() => {});
      throw error;
    }

    yield {
      stage: "complete",
      id,
      imageUrl,
      key,
      originalPrompt: prompt,
      refinedPrompt,
      aspectRatio,
      steps,
      ...(typeof seed === "number" ? { seed } : {}),
      contentType: resolvedContentType,
      createdAt,
    };
  } catch (error) {
    if (!requestSignal.aborted) {
      yield {
        stage: "error",
        id,
        message: sanitizeProviderError(error, "Unexpected error during image generation."),
      };
    }
  } finally {
    releaseSlot?.();
  }
}

export function buildImageDownloadFilename(prompt: string, contentType: string): string {
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  return `satyaki-${slug || "image"}.${ext}`;
}
