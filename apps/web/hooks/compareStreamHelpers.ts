import type { ImageAspectRatio } from "@satyaki/types";
import { CLOUDFLARE_FLUX_MODEL_ID } from "@/lib/arena/constants";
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

/** Resolves single-model, 3-model arena, or single-model image generation target configuration. */
export function resolveTurnTarget(params: {
  isImageTurn: boolean;
  responseMode: ResponseMode;
  singleModelId: string;
  arenaModels: readonly string[];
}): TurnTarget {
  const { isImageTurn, responseMode, singleModelId, arenaModels } = params;
  const isArenaTurn = !isImageTurn && responseMode === "arena";
  const resolvedSingle = isImageTurn ? CLOUDFLARE_FLUX_MODEL_ID : singleModelId;
  return {
    isArenaTurn,
    modelsToRun: isArenaTurn ? [...arenaModels] : [resolvedSingle],
    singleModelId: isArenaTurn ? undefined : resolvedSingle,
  };
}

export function buildPendingAssistantMessage(params: {
  id: string;
  prompt: string;
  createdAt: number;
  selectedModel: GeminiModelId;
  composerMode: GeminiComposerMode;
  toolId: GeminiToolId | null;
  isImageTurn: boolean;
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
  };
}

export function buildPromptWithContext(params: {
  userContent: string;
  activeGem: GeminiGem | null | undefined;
  customInstructions: string;
  toolUsed: GeminiToolId | null;
}): string {
  const instructions = params.customInstructions.trim();
  return [
    params.activeGem
      ? `[Persona: ${params.activeGem.name}] ${params.activeGem.instruction}`
      : "",
    instructions ? `[User instructions]: ${instructions}` : "",
    params.toolUsed ? `[Preferred tool focus: ${params.toolUsed}]` : "",
    params.userContent,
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
