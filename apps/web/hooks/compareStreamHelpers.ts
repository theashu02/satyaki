import type {
  ImageAspectRatio,
  McpConnectionPublic,
  WebSearchMode,
} from "@satyaki/types";
import {
  CLOUDFLARE_FLUX_MODEL_ID,
  OPENROUTER_FREE_MODEL_ID,
} from "@/lib/arena/constants";
import type { ResponseMode } from "@/store/arenaConfigSlice";
import type { ArenaStreamState } from "@/store/arenaStreamSlice";
import type {
  GeminiAttachment,
  GeminiComposerMode,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiModelId,
  GeminiToolId,
  GeminiWebSearchState,
} from "@/types/gemini";

export function getStreamErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The compare request failed";
}

export function isImageAttachment(file: GeminiAttachment): boolean {
  return file.mimeType.startsWith("image/") || Boolean(file.previewUrl);
}

export function isImageMessageOrThread(
  message?: Pick<GeminiMessage, "toolId" | "generatedImage"> | null,
): boolean {
  return (
    message?.toolId === "create-images" || Boolean(message?.generatedImage)
  );
}

export function createPendingImageState(
  id: string,
  originalPrompt: string,
  options?: {
    aspectRatio?: ImageAspectRatio;
    parentImageId?: string;
    sourceAttachmentName?: string;
  },
): GeminiGeneratedImage {
  return {
    id,
    originalPrompt,
    refinedPrompt: null,
    stage: "refining",
    imageUrl: null,
    key: null,
    error: null,
    aspectRatio: options?.aspectRatio,
    parentImageId: options?.parentImageId,
    sourceAttachmentName: options?.sourceAttachmentName,
  };
}

export function buildImageGenerationPrompt(params: {
  prompt: string;
  attachments?: readonly GeminiAttachment[];
  previousImage?: GeminiGeneratedImage | null;
}): string {
  const cleanPrompt = params.prompt.trim();
  const imageAttachments = (params.attachments ?? []).filter(isImageAttachment);

  if (imageAttachments.length > 0) {
    const attachmentNames = imageAttachments.map((f) => f.name).join(", ");
    return `Create an edited image based on the uploaded reference image (${attachmentNames}) according to this instruction: ${cleanPrompt}`;
  }

  if (params.previousImage) {
    const baseDescription =
      params.previousImage.refinedPrompt?.trim() ||
      params.previousImage.originalPrompt.trim();
    if (baseDescription) {
      return `Edit the previously generated scene (${baseDescription}) while preserving the main subject, framing, and core visual identity, applying this change: ${cleanPrompt}`;
    }
  }

  return cleanPrompt;
}

export interface TurnTarget {
  isArenaTurn: boolean;
  modelsToRun: string[];
  singleModelId: string | undefined;
}

/** Resolves single-model, 3-model arena, connector single-model, web-search free summarizer, or image target configuration. */
export function resolveTurnTarget(params: {
  isImageTurn: boolean;
  isWebSearchTurn?: boolean;
  hasActiveConnectors?: boolean;
  responseMode: ResponseMode;
  singleModelId: string;
  arenaModels: readonly string[];
}): TurnTarget {
  const {
    isImageTurn,
    isWebSearchTurn = false,
    hasActiveConnectors = false,
    responseMode,
    singleModelId,
    arenaModels,
  } = params;
  if (isImageTurn) {
    return {
      isArenaTurn: false,
      modelsToRun: [CLOUDFLARE_FLUX_MODEL_ID],
      singleModelId: CLOUDFLARE_FLUX_MODEL_ID,
    };
  }
  if (isWebSearchTurn) {
    return {
      isArenaTurn: false,
      modelsToRun: [OPENROUTER_FREE_MODEL_ID],
      singleModelId: OPENROUTER_FREE_MODEL_ID,
    };
  }
  if (hasActiveConnectors) {
    return {
      isArenaTurn: false,
      modelsToRun: [singleModelId],
      singleModelId,
    };
  }
  const isArenaTurn = responseMode === "arena";
  return {
    isArenaTurn,
    modelsToRun: isArenaTurn ? [...arenaModels] : [singleModelId],
    singleModelId: isArenaTurn ? undefined : singleModelId,
  };
}

export function createPendingWebSearchState(
  mode: WebSearchMode = "fast",
): GeminiWebSearchState {
  return {
    status: "preparing",
    queries: [],
    sources: [],
    truncated: false,
    mode,
  };
}

export function resolveActiveConnectorIds(
  configuredConnectors: readonly McpConnectionPublic[],
  excludedConnectorIds: readonly string[],
  explicitEnabledIds: readonly string[] = [],
): string[] {
  const excluded = new Set(excludedConnectorIds);
  const autoIds = configuredConnectors
    .filter(
      (conn) =>
        conn.enabled && conn.status === "connected" && !excluded.has(conn.id),
    )
    .map((conn) => conn.id);
  const combined = new Set([
    ...autoIds,
    ...explicitEnabledIds.filter((id) => !excluded.has(id)),
  ]);
  return Array.from(combined);
}

export function cleanSearchQueryText(rawPrompt: string): string {
  return rawPrompt
    .replace(/^\s*@Web Search\b\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildPendingAssistantMessage(params: {
  id: string;
  prompt: string;
  createdAt: number;
  selectedModel: GeminiModelId;
  composerMode: GeminiComposerMode;
  toolId: GeminiToolId | null;
  isImageTurn: boolean;
  isWebSearchTurn?: boolean;
  webSearchMode?: WebSearchMode;
  isArenaTurn: boolean;
  singleModelId: string | undefined;
  aspectRatio?: ImageAspectRatio;
  parentImageId?: string;
  sourceAttachmentName?: string;
}): GeminiMessage {
  return {
    id: params.id,
    role: "assistant",
    content: "",
    createdAt: params.createdAt,
    modelId: params.selectedModel,
    composerMode: params.composerMode,
    toolId: params.toolId,
    isStreaming: true,
    isArena: params.isArenaTurn,
    singleModelId: params.singleModelId,
    generatedImage: params.isImageTurn
      ? createPendingImageState(params.id, params.prompt, {
          aspectRatio: params.aspectRatio,
          parentImageId: params.parentImageId,
          sourceAttachmentName: params.sourceAttachmentName,
        })
      : undefined,
    webSearch:
      !params.isImageTurn && params.isWebSearchTurn
        ? createPendingWebSearchState(params.webSearchMode)
        : undefined,
  };
}

export function buildPromptWithContext(params: {
  userContent: string;
  activeGem: GeminiGem | null | undefined;
  customInstructions: string;
  toolUsed: GeminiToolId | null;
}): string {
  const instructions = params.customInstructions.trim();
  const includeToolHint =
    params.toolUsed &&
    params.toolUsed !== "create-images" &&
    params.toolUsed !== "web-search";
  const content =
    params.toolUsed === "web-search"
      ? cleanSearchQueryText(params.userContent) || params.userContent
      : params.userContent;
  return [
    params.activeGem
      ? `[Persona: ${params.activeGem.name}] ${params.activeGem.instruction}`
      : "",
    instructions ? `[User instructions]: ${instructions}` : "",
    includeToolHint ? `[Preferred tool focus: ${params.toolUsed}]` : "",
    content,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function selectArenaWinningContent(
  modelsToRun: readonly string[],
  arenaState: ArenaStreamState,
): string {
  const winnerId = arenaState.judge.verdict?.winnerModel;
  return (
    (winnerId ? arenaState.byModel[winnerId]?.text : undefined) ||
    modelsToRun
      .map((id) => arenaState.byModel[id]?.text)
      .find((text) => Boolean(text && text.trim())) ||
    "Stream stopped before a response completed."
  );
}
