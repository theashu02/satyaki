"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  convertImageBlobToPng,
  downloadBlobFile,
  isAbortError,
} from "@/common";
import { useClipboardCopy, useTransientFlag } from "@/common/hooks";
import { getImageDownloadUrl } from "@/lib/api";
import { queryKeys } from "@/hooks/queries";

const MAX_CACHED_IMAGE_BLOBS = 6;
const IMAGE_BLOB_STALE_MS = 60 * 1000;
const IMAGE_BLOB_GC_MS = 2 * 60 * 1000;

function resolveImageExtension(
  mimeType: string | undefined,
  url: string,
): string {
  const normalized = (mimeType ?? "").toLowerCase();
  if (normalized.includes("png")) return "png";
  if (normalized.includes("webp")) return "webp";
  if (normalized.includes("gif")) return "gif";
  if (normalized.includes("jpeg") || normalized.includes("jpg")) return "jpg";

  const match = /\.([a-z0-9]{3,4})(?:$|[?#])/i.exec(url);
  if (match?.[1]) {
    const ext = match[1].toLowerCase();
    if (ext === "jpeg") return "jpg";
    if (ext === "png" || ext === "webp" || ext === "gif" || ext === "jpg") {
      return ext;
    }
  }
  return "jpg";
}

export function useGeneratedImageActions(params: {
  id: string;
  prompt: string;
  imageUrl: string | null;
}) {
  const { id, prompt, imageUrl } = params;
  const queryClient = useQueryClient();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [refinedExpanded, setRefinedExpanded] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const { copied, copyText, markCopied } = useClipboardCopy(1800);
  const { active: shared, trigger: triggerShared } = useTransientFlag(1800);

  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const downloadingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const beginAbortableRequest = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    return controller;
  }, []);

  const fetchCachedImageBlob = useCallback(
    async (url: string, signal: AbortSignal): Promise<Blob> => {
      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      const blob = await queryClient.fetchQuery<Blob>({
        queryKey: queryKeys.images.blob(url),
        queryFn: async ({ signal: querySignal }) => {
          const mergedSignal =
            typeof AbortSignal.any === "function"
              ? AbortSignal.any([querySignal, signal])
              : querySignal;
          const response = await fetch(url, { signal: mergedSignal });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          return response.blob();
        },
        staleTime: IMAGE_BLOB_STALE_MS,
        gcTime: IMAGE_BLOB_GC_MS,
        retry: false,
      });

      const cachedBlobs = queryClient.getQueryCache().findAll({
        queryKey: [...queryKeys.images.all, "blob"],
      });
      if (cachedBlobs.length > MAX_CACHED_IMAGE_BLOBS) {
        cachedBlobs.sort(
          (a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt,
        );
        const evictCount = cachedBlobs.length - MAX_CACHED_IMAGE_BLOBS;
        for (let i = 0; i < evictCount; i += 1) {
          const oldest = cachedBlobs[i];
          if (oldest && oldest.state.fetchStatus !== "fetching") {
            queryClient.removeQueries({
              queryKey: oldest.queryKey,
              exact: true,
            });
          }
        }
      }

      return blob;
    },
    [queryClient],
  );

  const downloadImage = useCallback(async () => {
    if (!imageUrl || downloadingRef.current) return;
    const controller = beginAbortableRequest();
    downloadingRef.current = true;
    setIsDownloading(true);

    try {
      const blob = await fetchCachedImageBlob(imageUrl, controller.signal);
      if (!controller.signal.aborted) {
        const ext = resolveImageExtension(blob.type, imageUrl);
        downloadBlobFile(`generated-${id}.${ext}`, blob);
      }
    } catch (error) {
      if (!isAbortError(error, controller.signal)) {
        try {
          const proxyBlob = await fetchCachedImageBlob(
            getImageDownloadUrl(id),
            controller.signal,
          );
          if (!controller.signal.aborted) {
            const ext = resolveImageExtension(proxyBlob.type, imageUrl);
            downloadBlobFile(`generated-${id}.${ext}`, proxyBlob);
            return;
          }
        } catch (fallbackError) {
          if (!isAbortError(fallbackError, controller.signal)) {
            window.open(imageUrl, "_blank", "noopener,noreferrer");
          }
        }
      }
    } finally {
      downloadingRef.current = false;
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (mountedRef.current) {
        setIsDownloading(false);
      }
    }
  }, [beginAbortableRequest, fetchCachedImageBlob, id, imageUrl]);

  const copyImage = useCallback(async () => {
    if (!imageUrl) return;
    const controller = beginAbortableRequest();

    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        "write" in navigator.clipboard &&
        typeof ClipboardItem !== "undefined"
      ) {
        const rawBlob = await fetchCachedImageBlob(imageUrl, controller.signal);
        const pngBlob = await convertImageBlobToPng(rawBlob);
        if (controller.signal.aborted) return;
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": pngBlob }),
        ]);
        if (mountedRef.current) {
          markCopied();
        }
      } else {
        await copyText(imageUrl);
      }
    } catch (error) {
      if (!isAbortError(error, controller.signal)) {
        await copyText(imageUrl);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [
    beginAbortableRequest,
    copyText,
    fetchCachedImageBlob,
    imageUrl,
    markCopied,
  ]);

  const shareImage = useCallback(async () => {
    if (!imageUrl) return;
    try {
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function"
      ) {
        await navigator.share({
          title: "AI Generated Image",
          text: prompt,
          url: imageUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(imageUrl);
      }
      if (mountedRef.current) {
        triggerShared();
      }
    } catch {
      // User dismissed share sheet or clipboard permission denied
    }
  }, [imageUrl, prompt, triggerShared]);

  const toggleRefinedExpanded = useCallback(() => {
    setRefinedExpanded((prev) => !prev);
  }, []);

  const markLoaded = useCallback(() => {
    if (imageUrl) setLoadedUrl(imageUrl);
  }, [imageUrl]);

  const markFailed = useCallback(() => {
    if (imageUrl) setFailedUrl(imageUrl);
  }, [imageUrl]);

  return {
    previewOpen,
    setPreviewOpen,
    refinedExpanded,
    toggleRefinedExpanded,
    isImageLoaded: imageUrl !== null && loadedUrl === imageUrl,
    isImageFailed: imageUrl !== null && failedUrl === imageUrl,
    markLoaded,
    markFailed,
    isDownloading,
    copied,
    shared,
    downloadImage,
    copyImage,
    shareImage,
  };
}
