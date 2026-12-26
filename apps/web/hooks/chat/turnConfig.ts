import type { ImageAspectRatio, McpConnectionPublic, WebSearchMode } from "@satyaki/types";
import {
  cleanDeveloperQuery,
  cleanResearchPaperQuery,
  createEntityId,
  type GeminiAttachment,
  type GeminiComposerMode,
  type GeminiGeneratedImage,
  type GeminiMessage,
  type GeminiModelId,
  type GeminiToolId,
} from "@/common";
import type { ChatStreamExtraBody } from "@/lib/api/chat";
import { selectActiveGem, type RootState } from "@/store";
import {
  buildSystemInstruction,
  cleanSearchQueryText,
  createPendingImageState,
  resolveActiveConnectorIds,
  resolveTurnMode,
  resolveTurnModelId,
  type ResolvedTurnMode,
} from "./helpers";
import {
  cloneMessageParts,
  deriveMessageViewFromParts,
  type WorkspaceUIMessage,
  type WorkspaceUIMessagePart,
} from "./uiMessageParts";

export interface ActiveTurnTransportConfig {
  conversationId: string;
  isImageTurn: boolean;
  requestId: string;
  pendingAttachments?: GeminiAttachment[];
  turnMeta: {
    prompt: string;
    selectedModel: GeminiModelId;
    composerMode: GeminiComposerMode;
    toolId: GeminiToolId | null;
    singleModelId: string;
    aspectRatio?: ImageAspectRatio;
    imageSteps?: number;
    parentImageId?: string;
    sourceAttachmentName?: string;
  };
  chatBody?: ChatStreamExtraBody;
}

export interface PreparedTurnSubmission {
  readonly mode: ResolvedTurnMode;
  readonly modelId: string;
  readonly transportConfig: ActiveTurnTransportConfig;
}

function hasValidPrompt(prompt: string, mode: ResolvedTurnMode, attachmentCount: number): boolean {
  if (mode.isImageTurn) return prompt.length > 0;
  if (mode.isResearchPaperTurn) return cleanResearchPaperQuery(prompt).length > 0;
  if (mode.isDeveloperSearchTurn) return cleanDeveloperQuery(prompt).length > 0;
  return prompt.length > 0 || attachmentCount > 0;
}

function buildChatBody(
  state: RootState,
  params: {
    modelId: string;
    requestId: string;
    prompt: string;
    mode: ResolvedTurnMode;
    webSearchMode: WebSearchMode;
    attachments?: readonly GeminiAttachment[];
    enabledConnectors: string[];
  },
): ChatStreamExtraBody {
  const { mode, prompt } = params;
  const attachmentIds = (params.attachments ?? [])
    .map((att) => att.documentAttachmentId)
    .filter((id): id is string => Boolean(id));
  const systemInstruction = buildSystemInstruction({
    activeGem: selectActiveGem(state),
    customInstructions: state.conversations.settings.customInstructions,
    toolUsed: mode.toolUsed,
  });

  const body: ChatStreamExtraBody = { model: params.modelId, requestId: params.requestId };
  if (systemInstruction) body.systemInstruction = systemInstruction;
  if (prompt) body.userPrompt = prompt;
  if (attachmentIds.length > 0) body.attachmentIds = attachmentIds;
  if (mode.isWebSearchTurn) {
    body.webSearch = true;
    body.searchQuery = cleanSearchQueryText(prompt) || prompt;
    body.searchMode = params.webSearchMode;
  }
  if (mode.isResearchPaperTurn) {
    body.researchPaper = true;
    body.researchQuery = cleanResearchPaperQuery(prompt) || prompt;
  }
  if (mode.isDeveloperSearchTurn) {
    body.developerSearch = true;
    body.developerQuery = cleanDeveloperQuery(prompt) || prompt;
  }
  if (!mode.isIndexTurn && params.enabledConnectors.length > 0) {
    body.enabledConnectors = params.enabledConnectors;
  }
  return body;
}

export function findPrecedingUserMessage(
  messageIds: readonly string[],
  messagesById: Readonly<Record<string, GeminiMessage>>,
  fromIndex: number,
): GeminiMessage | undefined {
  for (let i = fromIndex - 1; i >= 0; i -= 1) {
    const id = messageIds[i];
    const msg = id ? messagesById[id] : undefined;
    if (msg?.role === "user") return msg;
  }
  return undefined;
}

/** Resolves turn mode, validates input, and builds the Eden transport payload in one step. */
export function prepareTurnSubmission(
  state: RootState,
  params: {
    conversationId: string;
    prompt: string;
    fallbackPrompt?: string;
    baseTool: GeminiToolId | null;
    configuredConnectors: readonly McpConnectionPublic[];
    attachmentCount: number;
    attachments?: readonly GeminiAttachment[];
    existingProvider?: string | null;
    fallbackToolId?: GeminiToolId | string | null;
    checkConnectors?: boolean;
    existingImage?: GeminiGeneratedImage;
    editTargetImageId?: string;
    sourceAttachmentName?: string;
    pendingAttachments?: GeminiAttachment[];
    webSearchMode?: WebSearchMode;
  },
): PreparedTurnSubmission | null {
  const { composer } = state;
  const enabledConnectors = resolveActiveConnectorIds(
    params.configuredConnectors,
    composer.excludedConnectorIds,
    composer.enabledConnectorIds,
  );
  const mode = resolveTurnMode({
    prompt: params.prompt,
    baseTool: params.baseTool,
    hasActiveConnectors: params.checkConnectors !== false && enabledConnectors.length > 0,
    existingProvider: params.existingProvider,
    fallbackToolId: params.fallbackToolId,
  });

  if (!hasValidPrompt(params.prompt, mode, params.attachmentCount)) return null;

  const resolvedPrompt = params.prompt || params.fallbackPrompt || "";
  const modelId = resolveTurnModelId({
    isImageTurn: mode.isImageTurn,
    isWebSearchTurn: mode.isWebSearchTurn,
    isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
    chatModelId: composer.chatModelId,
  });
  const requestId = createEntityId("req");
  const isImage = mode.isImageTurn;
  const isFollowUpEdit =
    isImage && !params.sourceAttachmentName && Boolean(params.editTargetImageId);

  return {
    mode,
    modelId,
    transportConfig: {
      conversationId: params.conversationId,
      isImageTurn: isImage,
      requestId,
      pendingAttachments: params.pendingAttachments,
      turnMeta: {
        prompt: resolvedPrompt,
        selectedModel: composer.selectedModel,
        composerMode: composer.composerMode,
        toolId: mode.toolUsed,
        singleModelId: modelId,
        aspectRatio: isImage ? (params.existingImage?.aspectRatio ?? composer.imageAspectRatio) : undefined,
        imageSteps: isImage ? (params.existingImage?.steps ?? composer.imageSteps) : undefined,
        parentImageId: isImage
          ? (params.existingImage?.parentImageId ?? (isFollowUpEdit ? params.editTargetImageId : undefined))
          : undefined,
        sourceAttachmentName: isImage
          ? (params.sourceAttachmentName ?? params.existingImage?.sourceAttachmentName)
          : undefined,
      },
      ...(isImage
        ? {}
        : {
            chatBody: buildChatBody(state, {
              modelId,
              requestId,
              prompt: resolvedPrompt,
              mode,
              webSearchMode: params.webSearchMode ?? composer.webSearchMode,
              attachments: params.attachments,
              enabledConnectors,
            }),
          }),
    },
  };
}

/** Converts AI SDK UIMessages to Redux GeminiMessages, reusing unchanged historical entries. */
export function mapUIMessagesToGeminiMessages(params: {
  messages: readonly WorkspaceUIMessage[];
  existingById: Readonly<Record<string, GeminiMessage>>;
  lastPartsById: Map<string, readonly WorkspaceUIMessagePart[]>;
  cfg: ActiveTurnTransportConfig | null;
  isBusy: boolean;
  error?: Error;
  baseNow: number;
}): { mapped: GeminiMessage[]; consumedPendingAttachments: boolean } {
  const { messages, existingById, lastPartsById, cfg, isBusy, error, baseNow } = params;

  let lastIdx = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const role = messages[i]?.role;
    if (role === "user" || role === "assistant") {
      lastIdx = i;
      break;
    }
  }
  const lastRole = lastIdx >= 0 ? messages[lastIdx]?.role : undefined;
  const mapped: GeminiMessage[] = [];
  let consumedPendingAttachments = false;

  for (let i = 0; i < messages.length; i += 1) {
    const uiMsg = messages[i];
    if (!uiMsg || (uiMsg.role !== "user" && uiMsg.role !== "assistant")) continue;

    const existing = existingById[uiMsg.id];
    const isLastAssistant = uiMsg.role === "assistant" && i === lastIdx;
    const isLatestUser =
      uiMsg.role === "user" && (i === lastIdx || (i === lastIdx - 1 && lastRole === "assistant"));

    let resolvedAttachments = existing?.attachments;
    if (!resolvedAttachments && isLatestUser && cfg?.pendingAttachments) {
      resolvedAttachments = cfg.pendingAttachments;
      consumedPendingAttachments = true;
    }

    const canReuse =
      existing &&
      lastPartsById.get(uiMsg.id) === uiMsg.parts &&
      existing.isStreaming === (isLastAssistant && isBusy) &&
      existing.attachments === resolvedAttachments &&
      !(isLastAssistant && error);

    if (canReuse) {
      mapped.push(existing);
      continue;
    }

    const snapshotParts = cloneMessageParts(uiMsg.parts);
    lastPartsById.set(uiMsg.id, uiMsg.parts);

    const pendingImage =
      isLastAssistant && cfg?.isImageTurn
        ? createPendingImageState(uiMsg.id, cfg.turnMeta.prompt, {
            aspectRatio: cfg.turnMeta.aspectRatio,
            steps: cfg.turnMeta.imageSteps,
            parentImageId: cfg.turnMeta.parentImageId,
            sourceAttachmentName: cfg.turnMeta.sourceAttachmentName,
          })
        : undefined;
    const derived = deriveMessageViewFromParts(snapshotParts, {
      id: uiMsg.id,
      originalPrompt: cfg?.turnMeta.prompt,
      existingImage: existing?.generatedImage ?? pendingImage,
      existingWebSearch: existing?.webSearch,
      existingMcpCalls: existing?.mcpToolCalls,
    });
    const fallbackError =
      isLastAssistant && error && !derived.textContent && !derived.generatedImage
        ? `**Request error:** ${error.message}`
        : undefined;

    mapped.push({
      ...existing,
      id: uiMsg.id,
      role: uiMsg.role,
      content: fallbackError ?? (derived.textContent || existing?.content || ""),
      parts: snapshotParts as unknown as GeminiMessage["parts"],
      createdAt: existing?.createdAt ?? baseNow + mapped.length,
      modelId: existing?.modelId ?? cfg?.turnMeta.selectedModel,
      composerMode: existing?.composerMode ?? cfg?.turnMeta.composerMode,
      toolId: existing?.toolId !== undefined ? existing.toolId : (cfg?.turnMeta.toolId ?? null),
      singleModelId:
        existing?.singleModelId ??
        (uiMsg.role === "assistant" ? cfg?.turnMeta.singleModelId : undefined),
      attachments: resolvedAttachments,
      generatedImage: derived.generatedImage,
      webSearch: derived.webSearch,
      mcpToolCalls: derived.mcpToolCalls.length > 0 ? derived.mcpToolCalls : existing?.mcpToolCalls,
      feedback: existing?.feedback ?? null,
      isStreaming: isLastAssistant && isBusy,
    });
  }

  return { mapped, consumedPendingAttachments };
}
