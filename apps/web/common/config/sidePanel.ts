import type { GeminiCanvasArtifact } from "@/common/types";

export const DEFAULT_SIDE_PANEL_WIDTH_PX = 560;
export const MIN_SIDE_PANEL_WIDTH_PX = 380;
export const MAX_SIDE_PANEL_WIDTH_PX = 920;

export function clampSidePanelWidth(width: number): number {
  return Math.max(
    MIN_SIDE_PANEL_WIDTH_PX,
    Math.min(MAX_SIDE_PANEL_WIDTH_PX, Math.round(width)),
  );
}

export function resolveArtifactExtension(artifact: GeminiCanvasArtifact): string {
  switch (artifact.language.toLowerCase()) {
    case "html":
      return "html";
    case "typescript":
    case "ts":
      return "ts";
    case "tsx":
      return "tsx";
    case "markdown":
    case "md":
      return "md";
    default:
      return artifact.kind === "document" ? "md" : "txt";
  }
}
