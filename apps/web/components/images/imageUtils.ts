import type { ImageAspectRatio } from "@satyaki/types";

export const OVERLAY_CONTROL_CLASS =
  "rounded-full bg-[var(--gemini-overlay-btn)] text-white backdrop-blur-md hover:bg-[var(--gemini-overlay-btn-hover)] hover:text-white focus-visible:ring-white/80";

export const IMAGE_ASPECT_RATIOS: ReadonlyArray<{
  id: ImageAspectRatio;
  label: string;
}> = [
  { id: "1:1", label: "1:1 Square" },
  { id: "16:9", label: "16:9 Landscape" },
  { id: "9:16", label: "9:16 Portrait" },
  { id: "4:3", label: "4:3 Classic" },
  { id: "3:4", label: "3:4 Poster" },
];

const ASPECT_CLASS_MAP: Record<ImageAspectRatio, string> = {
  "1:1": "aspect-square",
  "16:9": "aspect-video",
  "9:16": "aspect-[9/16]",
  "4:3": "aspect-[4/3]",
  "3:4": "aspect-[3/4]",
};

export function getAspectRatioClass(aspectRatio?: ImageAspectRatio): string {
  return ASPECT_CLASS_MAP[aspectRatio ?? "1:1"];
}

export function shouldBypassNextImageOptimization(url: string): boolean {
  return (
    url.startsWith("blob:") ||
    url.startsWith("data:") ||
    url.startsWith("http://localhost") ||
    url.startsWith("http://127.0.0.1") ||
    /\/api\/images\/[^/]+\/file(?:\?|$)/.test(url)
  );
}
