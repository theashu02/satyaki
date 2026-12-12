import type {
  ImageAspectRatio,
  McpConnectionPublic,
  WebSearchMode,
} from "@satyaki/types";
import {
  CLOUDFLARE_FLUX_MODEL_ID,
  OPENROUTER_FREE_MODEL_ID,
} from "@/lib/gemini/models";
import type {
  GeminiAttachment,
  GeminiComposerMode,
  GeminiConversation,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiModelId,
  GeminiToolId,
  GeminiWebSearchState,
} from "@/types/gemini";

export function getStreamErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The chat request failed";
}

export function isImageAttachment(file: GeminiAttachment): boolean {
  return file.mimeType.startsWith("image/") || Boolean(file.previewUrl);
}

export function isPdfAttachment(file: GeminiAttachment): boolean {
  return (
    file.mimeType === "application/pdf" ||
    Boolean(file.pdfJobId) ||
    Boolean(file.pdfArtifactId) ||
    file.name.toLowerCase().endsWith(".pdf")
  );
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

/** Resolves the single model ID for chat, live web search, or image generation turns. */
export function resolveTurnModelId(params: {
  isImageTurn: boolean;
  isWebSearchTurn?: boolean;
  chatModelId: string;
}): string {
  const { isImageTurn, isWebSearchTurn = false, chatModelId } = params;
  if (isImageTurn) {
    return CLOUDFLARE_FLUX_MODEL_ID;
  }
  if (isWebSearchTurn) {
    return OPENROUTER_FREE_MODEL_ID;
  }
  return chatModelId;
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
  singleModelId: string;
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

/**
 * Finds the best default PDF artifact in a conversation for follow-up edits
 * when no attachment or open preview overrides it. Prefers the newest committed
 * generated PDF (editable via patch_pdf), falling back to the newest uploaded PDF.
 */
export function resolveConversationDefaultPdfArtifactId(
  conversation?: Pick<GeminiConversation, "messages"> | null,
): string | undefined {
  if (!conversation) return undefined;
  let fallbackUploadedId: string | undefined;

  for (let i = conversation.messages.length - 1; i >= 0; i--) {
    const msg = conversation.messages[i];
    if (!msg) continue;

    if (msg.pdfJobs && msg.pdfJobs.length > 0) {
      for (let j = msg.pdfJobs.length - 1; j >= 0; j--) {
        const job = msg.pdfJobs[j];
        if (!job?.artifactId || job.stage === "failed") continue;
        if (job.mode === "generated") {
          return job.artifactId;
        }
        if (!fallbackUploadedId) {
          fallbackUploadedId = job.artifactId;
        }
      }
    }

    if (!fallbackUploadedId && msg.attachments) {
      for (let j = msg.attachments.length - 1; j >= 0; j--) {
        const att = msg.attachments[j];
        if (att?.pdfArtifactId && att.pdfStage !== "failed") {
          fallbackUploadedId = att.pdfArtifactId;
          break;
        }
      }
    }
  }

  return fallbackUploadedId;
}
