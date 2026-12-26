import type { WebSearchMode } from "@satyaki/types";
import {
  GEMINI_TOOLS,
  getChatModelLabel,
  getWebSearchModeLabel,
  stripDeveloperMentions,
  stripResearchPaperMentions,
  type GeminiComposerMode,
  type GeminiToolId,
  type GeminiToolOption,
} from "@/common";

export const COMPOSER_FILE_ACCEPT = {
  image: "image/*",
  chat: "application/pdf,image/*,.pdf,.csv,.json,text/csv,application/json",
} as const;

const TOOL_MENTION_STRIPPERS: Partial<
  Record<GeminiToolId, (value: string) => string>
> = {
  "research-paper": stripResearchPaperMentions,
  "developer-search": stripDeveloperMentions,
};

export function resolveComposerToolId(params: {
  activeTool: GeminiToolId | null;
  isImageMode: boolean;
  isWebSearchEnabled: boolean;
}): GeminiToolId | null {
  if (params.isImageMode) return "create-images";
  if (params.activeTool === "web-search" && !params.isWebSearchEnabled) {
    return null;
  }
  return params.activeTool;
}

export function getComposerToolMeta(
  toolId: GeminiToolId | null,
): GeminiToolOption | null {
  if (!toolId) return null;
  return GEMINI_TOOLS.find((tool) => tool.id === toolId) ?? null;
}

export function stripMentionsForTool(
  toolId: GeminiToolId,
  value: string,
): string {
  const strip = TOOL_MENTION_STRIPPERS[toolId];
  return strip ? strip(value) : value;
}

export function resolveComposerPlaceholder(params: {
  isImageMode: boolean;
  hasAttachments: boolean;
  hasEditTargetImage: boolean;
  isWebSearchEnabled: boolean;
  webSearchMode: WebSearchMode;
  activeToolPlaceholder?: string;
  activeGemName: string | null;
  composerMode: GeminiComposerMode;
  chatModelId: string;
}): string {
  if (
    params.isImageMode &&
    (params.hasAttachments || params.hasEditTargetImage)
  ) {
    return "Describe how to edit or refine this image...";
  }
  if (params.isImageMode) {
    return "Describe your image";
  }
  if (params.isWebSearchEnabled) {
    return `Search live web (${getWebSearchModeLabel(params.webSearchMode)})`;
  }
  if (params.activeToolPlaceholder) {
    return params.activeToolPlaceholder;
  }
  if (params.activeGemName) {
    return `Ask ${params.activeGemName}...`;
  }
  if (params.composerMode === "task") {
    return "Describe a task or workflow...";
  }
  return `Ask ${getChatModelLabel(params.chatModelId)}`;
}
