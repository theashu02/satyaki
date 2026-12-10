"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { convertImageBlobToPng, downloadBlobFile } from "@/lib/gemini/download";
import { useTransientFlag } from "./useTransientState";

function resolveImageExtension(mimeType: string | undefined, url: string): string {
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

function isAbortLike(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function useGeneratedImageActions(params: {
  id: string;
  prompt: string;
  imageUrl: string | null;
}) {
  const { id, prompt, imageUrl } = params;

  const [previewOpen, setPreviewOpen] = useState(false);
  const [refinedExpanded, setRefinedExpanded] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const { active: copied, trigger: triggerCopied } = useTransientFlag(1800);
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

  const downloadImage = useCallback(async () => {
    if (!imageUrl || downloadingRef.current) return;
    const controller = beginAbortableRequest();
    downloadingRef.current = true;
    setIsDownloading(true);

    try {
      const response = await fetch(imageUrl, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      if (!controller.signal.aborted) {
        const ext = resolveImageExtension(blob.type, imageUrl);
        downloadBlobFile(`generated-${id}.${ext}`, blob);
      }
    } catch (error) {
      if (!isAbortLike(error)) {
        window.open(imageUrl, "_blank", "noopener,noreferrer");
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
  }, [beginAbortableRequest, id, imageUrl]);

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
        const response = await fetch(imageUrl, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const rawBlob = await response.blob();
        const pngBlob = await convertImageBlobToPng(rawBlob);
        if (controller.signal.aborted) return;
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": pngBlob }),
        ]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(imageUrl);
      }
      if (mountedRef.current) {
        triggerCopied();
      }
    } catch (error) {
      if (!isAbortLike(error)) {
        try {
          await navigator.clipboard?.writeText(imageUrl);
          if (mountedRef.current) {
            triggerCopied();
          }
        } catch {
          // Clipboard permission denied
        }
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [beginAbortableRequest, imageUrl, triggerCopied]);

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
