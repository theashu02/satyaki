import {
  detectImageContentType,
  generateImageWithCloudflare,
  refineImagePrompt,
  sanitizeProviderError,
  type GeneratedImageRecord,
  type ImageAspectRatio,
  type ImageStreamEvent,
} from "@satyaki/ai";
import { AppError, notFoundError } from "../../common/errors/app-error.js";
import { logger } from "../../common/logging/logger.js";
import {
  createLazyDefaultImageCatalog,
  createMemoryImageCatalog,
  type ImageCatalogStore,
} from "./catalog.js";
import {
  deleteGeneratedImage,
  readGeneratedImage,
  uploadGeneratedImage,
} from "./storage.js";

const MAX_CONCURRENT_GENERATIONS = 4;
const DEFAULT_MAX_WAITERS = 64;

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

export function resolveImagesDependencies(
  deps: Partial<ImagesRouteDeps>,
): ImagesRouteDeps {
  const catalog =
    deps.catalog ??
    (deps.uploadImage && deps.uploadImage !== DEFAULT_IMAGES_ROUTE_DEPS.uploadImage
      ? createMemoryImageCatalog()
      : createLazyDefaultImageCatalog());
  return {
    ...DEFAULT_IMAGES_ROUTE_DEPS,
    ...deps,
    catalog,
  };
}

interface SemaphoreWaiter {
  resolve: (release: () => void) => void;
  reject: (error: unknown) => void;
  cleanup: () => void;
}

/**
 * Bounded O(1) FIFO concurrency semaphore using a Set for constant-time
 * enqueue, dequeue, and abort removal without unbounded queue growth.
 */
export function createConcurrencySemaphore(
  maxConcurrency: number,
  maxQueueSize = DEFAULT_MAX_WAITERS,
) {
  let activeCount = 0;
  const waiters = new Set<SemaphoreWaiter>();

  const createReleaser = () => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      activeCount = Math.max(0, activeCount - 1);
      while (waiters.size > 0 && activeCount < maxConcurrency) {
        const next = waiters.values().next().value;
        if (!next) break;
        waiters.delete(next);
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
    if (waiters.size >= maxQueueSize) {
      throw new AppError(
        503,
        "IMAGE_QUEUE_FULL",
        "Image generation queue is currently full. Please retry shortly.",
      );
    }

    return new Promise<() => void>((resolve, reject) => {
      const onAbort = () => {
        waiters.delete(entry);
        cleanup();
        reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      };
      const cleanup = () => {
        signal.removeEventListener("abort", onAbort);
      };
      const entry: SemaphoreWaiter = { resolve, reject, cleanup };
      signal.addEventListener("abort", onAbort, { once: true });
      waiters.add(entry);
    });
  };
}

export async function getAuthorizedImageRecord(
  ownerId: string,
  id: string,
  deps: Pick<ImagesRouteDeps, "catalog">,
): Promise<GeneratedImageRecord> {
  const record = await deps.catalog.get(ownerId, id);
  if (!record) {
    throw notFoundError("Generated image not found.");
  }
  return record;
}

export async function getAuthorizedImageAsset(
  ownerId: string,
  id: string,
  deps: Pick<ImagesRouteDeps, "catalog" | "readImage">,
): Promise<{
  record: GeneratedImageRecord;
  bytes: Uint8Array;
  contentType: string;
}> {
  const record = await getAuthorizedImageRecord(ownerId, id, deps);
  const object = await deps.readImage(record.key);
  if (!object) {
    throw notFoundError("Image file not found in storage.");
  }
  return {
    record,
    bytes: object.bytes,
    contentType: record.contentType || object.contentType,
  };
}

export async function deleteAuthorizedImage(
  ownerId: string,
  id: string,
  deps: Pick<ImagesRouteDeps, "catalog" | "deleteImage">,
): Promise<{ deleted: true; id: string }> {
  const removed = await deps.catalog.remove(ownerId, id);
  if (!removed) {
    throw notFoundError("Generated image not found.");
  }
  await deps.deleteImage(removed.key).catch((error) => {
    logger.warn("Failed to delete image object from storage", {
      imageId: id,
      error: error instanceof Error ? error.message : String(error),
    });
  });
  return { deleted: true, id };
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
        message: sanitizeProviderError(
          error,
          "Unexpected error during image generation.",
        ),
      };
    }
  } finally {
    releaseSlot?.();
  }
}

export function buildImageDownloadFilename(
  prompt: string,
  contentType: string,
): string {
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const ext =
    contentType === "image/png"
      ? "png"
      : contentType === "image/webp"
        ? "webp"
        : "jpg";
  return `satyaki-${slug || "image"}.${ext}`;
}
