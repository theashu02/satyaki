"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type {
  ImageAspectRatio,
  McpConnectionPublic,
  WebSearchMode,
} from "@satyaki/types";
import {
  cleanDeveloperQuery,
  cleanResearchPaperQuery,
  createEntityId,
  deriveConversationTitle,
  getConversationPath,
  type GeminiAttachment,
  type GeminiComposerMode,
  type GeminiConversation,
  type GeminiGeneratedImage,
  type GeminiMessage,
  type GeminiModelId,
  type GeminiToolId,
} from "@/common";
import { API_URL } from "@/lib/api/client";
import { queryKeys } from "@/hooks/queries/keys";
import {
  clearAttachments,
  prependConversation,
  registerStoreAbortHandler,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
  revokeMessageAttachmentsThunk,
  selectActiveConversationRecord,
  selectActiveEditTargetImage,
  selectActiveGem,
  setActiveConversationId,
  setDraft,
  setIsStreaming as setComposerStreaming,
  setSourcesPanelCollapsed,
  setUnlinkedEditConversationId,
  syncConversationUIMessages,
} from "@/store";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { isImageAttachment } from "./attachments";
import {
  buildImageGenerationPrompt,
  buildSystemInstruction,
  cleanSearchQueryText,
  createPendingImageState,
  createPendingSearchStateForTurn,
  isImageMessageOrThread,
  resolveActiveConnectorIds,
  resolveTurnMode,
  resolveTurnModelId,
  sanitizeToolId,
  type ResolvedTurnMode,
} from "./helpers";
import {
  cloneMessageParts,
  deriveMessageViewFromParts,
  isImageToolPart,
  toWorkspaceUIMessage,
  type WorkspaceUIMessage,
} from "./uiMessageParts";

interface ActiveTurnTransportConfig {
  conversationId: string;
  isImageTurn: boolean;
  aspectRatio?: ImageAspectRatio;
  requestId: string;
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
  chatBody?: {
    model: string;
    systemInstruction?: string;
    userPrompt?: string;
    requestId: string;
    attachmentIds?: string[];
    webSearch?: boolean;
    searchQuery?: string;
    searchMode?: WebSearchMode;
    researchPaper?: boolean;
    researchQuery?: string;
    developerSearch?: boolean;
    developerQuery?: string;
    enabledConnectors?: string[];
  };
}

function hasValidPromptForTurn(
  promptText: string,
  mode: ResolvedTurnMode,
  attachmentCount: number,
): boolean {
  if (mode.isImageTurn) return promptText.length > 0;
  if (mode.isResearchPaperTurn)
    return cleanResearchPaperQuery(promptText).length > 0;
  if (mode.isDeveloperSearchTurn)
    return cleanDeveloperQuery(promptText).length > 0;
  return promptText.length > 0 || attachmentCount > 0;
}

export function useChatStream() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const queryClient = useQueryClient();

  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const pendingPdfChatId = useAppSelector(
    (state) => state.composer.pendingPdfChatId,
  );
  const [draftChatId, setDraftChatId] = useState(() => createEntityId("conv"));
  const effectiveChatId =
    activeConversationId ?? pendingPdfChatId ?? draftChatId;

  const turnConfigRef = useRef<ActiveTurnTransportConfig | null>(null);
  const pendingAttachmentsRef = useRef<GeminiAttachment[] | undefined>(
    undefined,
  );
  const hydratedConvIdRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<WorkspaceUIMessage>({
        api: `${API_URL}/api/chat`,
        credentials: "include",
        prepareSendMessagesRequest: ({ id, messages }) => {
          const cfg = turnConfigRef.current;
          if (cfg?.isImageTurn) {
            return {
              api: `${API_URL}/api/images/chat`,
              credentials: "include",
              body: {
                id,
                sessionId: id,
                messages,
                ...(cfg.aspectRatio ? { aspectRatio: cfg.aspectRatio } : {}),
              },
            };
          }

          return {
            api: `${API_URL}/api/chat`,
            credentials: "include",
            headers: cfg?.requestId
              ? { "Idempotency-Key": cfg.requestId }
              : undefined,
            body: {
              id,
              chatId: id,
              messages,
              ...(cfg?.chatBody ?? {}),
            },
          };
        },
      }),
    [],
  );

  const {
    messages,
    setMessages,
    sendMessage,
    regenerate,
    stop: stopChat,
    status,
    error,
    clearError,
  } = useChat<WorkspaceUIMessage>({
    id: effectiveChatId,
    transport,
    throttle: 50,
    onData: (dataPart) => {
      if (dataPart.type === "data-search-results") {
        dispatch(setSourcesPanelCollapsed(false));
      }
    },
    onFinish: ({ message }) => {
      const hasCompletedImage = message.parts.some(
        (part) => isImageToolPart(part) && part.state === "output-available",
      );
      if (hasCompletedImage) {
        dispatch(setUnlinkedEditConversationId(null));
        void queryClient.invalidateQueries({
          queryKey: [...queryKeys.images.all, "list"],
        });
      }
    },
  });

  const isBusy = status === "submitted" || status === "streaming";

  useEffect(() => {
    dispatch(setComposerStreaming(isBusy));
  }, [dispatch, isBusy]);

  useEffect(() => {
    return registerStoreAbortHandler(store, () => {
      void stopChat();
    });
  }, [stopChat, store]);

  // Hydrate useChat messages when switching between conversations or resetting to new chat.
  useEffect(() => {
    if (!activeConversationId) {
      if (hydratedConvIdRef.current !== null) {
        hydratedConvIdRef.current = null;
        turnConfigRef.current = null;
        setDraftChatId(createEntityId("conv"));
        setMessages([]);
      }
      return;
    }

    if (hydratedConvIdRef.current === activeConversationId) return;
    hydratedConvIdRef.current = activeConversationId;

    const state = store.getState();
    const record = state.conversations.byId[activeConversationId];
    if (!record) {
      setMessages([]);
      return;
    }

    const storedMessages = record.messageIds
      .map((id) => state.conversations.messagesById[id])
      .filter((m): m is GeminiMessage => Boolean(m))
      .map(toWorkspaceUIMessage);
    setMessages(storedMessages);
  }, [activeConversationId, setMessages, store]);

  // Keep Redux conversation state synchronized with useChat's UIMessage[] & parts.
  useEffect(() => {
    const targetConvId =
      activeConversationId ?? turnConfigRef.current?.conversationId ?? null;
    if (!targetConvId || messages.length === 0) return;

    const state = store.getState();
    const conv = state.conversations.byId[targetConvId];
    if (!conv) return;

    const cfg = turnConfigRef.current;
    const baseNow = Date.now();
    const pendingAttachments = pendingAttachmentsRef.current;
    let consumedPendingAttachments = false;

    const visibleMessages = messages.filter(
      (uiMsg): uiMsg is WorkspaceUIMessage & { role: "user" | "assistant" } =>
        uiMsg.role === "user" || uiMsg.role === "assistant",
    );

    const mapped: GeminiMessage[] = visibleMessages.map((uiMsg, idx) => {
      const existing = state.conversations.messagesById[uiMsg.id];
      const isLastAssistant =
        uiMsg.role === "assistant" && idx === visibleMessages.length - 1;
      // Deep-clone before deriving and storing in Redux so Immer never freezes
      // the live mutable UIMessage.parts array/objects owned by useChat.
      const snapshotParts = cloneMessageParts(uiMsg.parts);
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

      const fallbackErrorText =
        isLastAssistant &&
        status === "error" &&
        error &&
        !derived.textContent &&
        !derived.generatedImage
          ? `**Request error:** ${error.message}`
          : undefined;

      const isLatestUser =
        uiMsg.role === "user" &&
        (idx === visibleMessages.length - 1 ||
          (idx === visibleMessages.length - 2 &&
            visibleMessages[visibleMessages.length - 1]?.role === "assistant"));
      let resolvedAttachments = existing?.attachments;
      if (!resolvedAttachments && isLatestUser && pendingAttachments) {
        resolvedAttachments = pendingAttachments;
        consumedPendingAttachments = true;
      }

      const resolvedToolId =
        existing?.toolId !== undefined
          ? existing.toolId
          : (cfg?.turnMeta.toolId ?? null);
      const defaultAssistantModelId =
        uiMsg.role === "assistant" ? cfg?.turnMeta.singleModelId : undefined;

      return {
        id: uiMsg.id,
        role: uiMsg.role,
        content:
          fallbackErrorText ?? (derived.textContent || existing?.content || ""),
        parts: snapshotParts as unknown as GeminiMessage["parts"],
        createdAt: existing?.createdAt ?? baseNow + idx,
        modelId: existing?.modelId ?? cfg?.turnMeta.selectedModel,
        composerMode: existing?.composerMode ?? cfg?.turnMeta.composerMode,
        toolId: resolvedToolId,
        singleModelId: existing?.singleModelId ?? defaultAssistantModelId,
        attachments: resolvedAttachments,
        generatedImage: derived.generatedImage,
        webSearch: derived.webSearch,
        mcpToolCalls:
          derived.mcpToolCalls.length > 0
            ? derived.mcpToolCalls
            : existing?.mcpToolCalls,
        canvasArtifact: existing?.canvasArtifact,
        documentArtifacts: existing?.documentArtifacts,
        thinkingSummary: existing?.thinkingSummary,
        thinkingDurationSec: existing?.thinkingDurationSec,
        feedback: existing?.feedback ?? null,
        isStreaming: isLastAssistant && isBusy,
      };
    });

    if (consumedPendingAttachments) {
      pendingAttachmentsRef.current = undefined;
    }

    dispatch(
      syncConversationUIMessages({
        conversationId: targetConvId,
        messages: mapped,
        ...(status === "ready" || status === "error"
          ? { updatedAt: baseNow }
          : {}),
      }),
    );
  }, [activeConversationId, dispatch, error, isBusy, messages, status, store]);

  const getActiveConnectorIds = useCallback(() => {
    const { enabledConnectorIds, excludedConnectorIds } =
      store.getState().composer;
    const configured =
      queryClient.getQueryData<McpConnectionPublic[]>(
        queryKeys.connectors.list(),
      ) ?? [];
    return resolveActiveConnectorIds(
      configured,
      excludedConnectorIds,
      enabledConnectorIds,
    );
  }, [queryClient, store]);

  const buildTurnConfig = useCallback(
    (params: {
      conversationId: string;
      prompt: string;
      mode: ResolvedTurnMode;
      modelId: string;
      selectedModel: GeminiModelId;
      composerMode: GeminiComposerMode;
      imageAspectRatio?: ImageAspectRatio;
      imageSteps?: number;
      parentImageId?: string;
      sourceAttachmentName?: string;
      webSearchMode: WebSearchMode;
      attachments?: readonly GeminiAttachment[];
      enabledConnectors: readonly string[];
    }): ActiveTurnTransportConfig => {
      const state = store.getState();
      const activeGem = selectActiveGem(state);
      const requestId = createEntityId("req");
      const attachmentIds = (params.attachments ?? [])
        .map((att) => att.documentAttachmentId)
        .filter((id): id is string => Boolean(id));

      const systemInstruction = params.mode.isImageTurn
        ? undefined
        : buildSystemInstruction({
            activeGem,
            customInstructions:
              state.conversations.settings.customInstructions,
            toolUsed: params.mode.toolUsed,
          });

      return {
        conversationId: params.conversationId,
        isImageTurn: params.mode.isImageTurn,
        aspectRatio: params.imageAspectRatio,
        requestId,
        turnMeta: {
          prompt: params.prompt,
          selectedModel: params.selectedModel,
          composerMode: params.composerMode,
          toolId: params.mode.toolUsed,
          singleModelId: params.modelId,
          aspectRatio: params.imageAspectRatio,
          imageSteps: params.imageSteps,
          parentImageId: params.parentImageId,
          sourceAttachmentName: params.sourceAttachmentName,
        },
        ...(params.mode.isImageTurn
          ? {}
          : {
              chatBody: {
                model: params.modelId,
                requestId,
                ...(systemInstruction ? { systemInstruction } : {}),
                ...(params.prompt ? { userPrompt: params.prompt } : {}),
                ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
                ...(params.mode.isWebSearchTurn
                  ? {
                      webSearch: true,
                      searchQuery:
                        cleanSearchQueryText(params.prompt) || params.prompt,
                      searchMode: params.webSearchMode,
                    }
                  : {}),
                ...(params.mode.isResearchPaperTurn
                  ? {
                      researchPaper: true,
                      researchQuery:
                        cleanResearchPaperQuery(params.prompt) || params.prompt,
                    }
                  : {}),
                ...(params.mode.isDeveloperSearchTurn
                  ? {
                      developerSearch: true,
                      developerQuery:
                        cleanDeveloperQuery(params.prompt) || params.prompt,
                    }
                  : {}),
                ...(!params.mode.isIndexTurn &&
                params.enabledConnectors.length > 0
                  ? { enabledConnectors: [...params.enabledConnectors] }
                  : {}),
              },
            }),
      };
    },
    [store],
  );

  const stop = useCallback(() => {
    void stopChat();
    dispatch(setComposerStreaming(false));
  }, [dispatch, stopChat]);

  const sendPrompt = useCallback(
    async (overridePrompt?: string, overrideTool?: GeminiToolId | null) => {
      const state = store.getState();
      if (submittingRef.current || isBusy) return;

      const {
        selectedModel,
        chatModelId,
        composerMode,
        activeTool,
        draft,
        attachments,
        imageAspectRatio,
        imageSteps,
        webSearchMode,
      } = state.composer;
      const enabledConnectorIds = getActiveConnectorIds();
      const {
        activeConversationId: currentConvId,
        isTemporaryMode,
        activeGemId,
      } = state.workspaceUi;
      const editTargetImage = selectActiveEditTargetImage(state);

      const promptText = (overridePrompt ?? draft).trim();
      const baseToolUsed =
        overrideTool !== undefined ? overrideTool : activeTool;
      const mode = resolveTurnMode({
        prompt: promptText,
        baseTool: baseToolUsed,
        hasActiveConnectors: enabledConnectorIds.length > 0,
      });

      if (!hasValidPromptForTurn(promptText, mode, attachments.length)) {
        return;
      }

      submittingRef.current = true;
      try {
        const modelId = resolveTurnModelId({
          isImageTurn: mode.isImageTurn,
          isWebSearchTurn: mode.isWebSearchTurn,
          isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
          chatModelId,
        });
        const userContent =
          promptText || `Attached ${attachments.length} file(s)`;
        const firstImageAttachment = attachments.find(isImageAttachment);
        const isFollowUpEdit =
          mode.isImageTurn &&
          !firstImageAttachment &&
          Boolean(editTargetImage);
        const now = Date.now();
        pendingAttachmentsRef.current =
          attachments.length > 0 ? [...attachments] : undefined;

        let targetConversationId = currentConvId;
        const createdNewConversation = !targetConversationId;

        if (!targetConversationId) {
          targetConversationId = effectiveChatId;
          hydratedConvIdRef.current = targetConversationId;
          const newConversation: GeminiConversation = {
            id: targetConversationId,
            title: isTemporaryMode
              ? "Temporary chat"
              : deriveConversationTitle(userContent),
            updatedAt: now,
            pinned: false,
            isTemporary: isTemporaryMode,
            isTask: composerMode === "task",
            gemId: activeGemId,
            messages: [],
          };
          dispatch(prependConversation(newConversation));
          dispatch(setActiveConversationId(targetConversationId));
        }

        if (overridePrompt === undefined) {
          dispatch(setDraft(""));
        }
        dispatch(clearAttachments());

        if (createdNewConversation && !isTemporaryMode) {
          router.push(getConversationPath(targetConversationId));
        }

        turnConfigRef.current = buildTurnConfig({
          conversationId: targetConversationId,
          prompt: userContent,
          mode,
          modelId,
          selectedModel,
          composerMode,
          imageAspectRatio: mode.isImageTurn ? imageAspectRatio : undefined,
          imageSteps: mode.isImageTurn ? imageSteps : undefined,
          parentImageId: isFollowUpEdit ? editTargetImage?.id : undefined,
          sourceAttachmentName: mode.isImageTurn
            ? firstImageAttachment?.name
            : undefined,
          webSearchMode,
          attachments,
          enabledConnectors: enabledConnectorIds,
        });

        const outgoingText = mode.isImageTurn
          ? buildImageGenerationPrompt({
              prompt: userContent,
              attachments,
              previousImage: null,
            })
          : userContent;

        await sendMessage({ text: outgoingText });
      } finally {
        submittingRef.current = false;
      }
    },
    [
      buildTurnConfig,
      dispatch,
      effectiveChatId,
      getActiveConnectorIds,
      isBusy,
      router,
      sendMessage,
      store,
    ],
  );

  const editUserMessage = useCallback(
    async (messageId: string, newContent: string) => {
      const state = store.getState();
      if (submittingRef.current || isBusy) return;

      const activeRecord = selectActiveConversationRecord(state);
      if (!activeRecord) return;

      const msgIndex = activeRecord.messageIds.indexOf(messageId);
      if (msgIndex === -1) return;

      const messagesById = state.conversations.messagesById;
      const originalMsg = messagesById[messageId];
      if (!originalMsg) return;

      const {
        selectedModel,
        chatModelId,
        composerMode,
        activeTool,
        imageAspectRatio,
        imageSteps,
        webSearchMode,
      } = state.composer;
      const enabledConnectorIds = getActiveConnectorIds();
      const baseEffectiveTool =
        sanitizeToolId(originalMsg.toolId) ?? activeTool;
      const mode = resolveTurnMode({
        prompt: newContent,
        baseTool: baseEffectiveTool,
        hasActiveConnectors: enabledConnectorIds.length > 0,
      });

      if (
        !hasValidPromptForTurn(
          newContent.trim(),
          mode,
          originalMsg.attachments?.length ?? 0,
        )
      ) {
        return;
      }

      submittingRef.current = true;
      try {
        const modelId = resolveTurnModelId({
          isImageTurn: mode.isImageTurn,
          isWebSearchTurn: mode.isWebSearchTurn,
          isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
          chatModelId,
        });
        const now = Date.now();
        const trimmed = newContent.trim();
        const updatedUserMsg: GeminiMessage = {
          ...originalMsg,
          content: trimmed,
          parts: [{ type: "text", text: trimmed }],
          toolId: mode.toolUsed,
          createdAt: now,
        };

        const truncatedMessages: GeminiMessage[] = [];
        for (let i = msgIndex + 1; i < activeRecord.messageIds.length; i += 1) {
          const removedId = activeRecord.messageIds[i];
          const removedMsg = removedId ? messagesById[removedId] : undefined;
          if (removedMsg) truncatedMessages.push(removedMsg);
        }
        if (truncatedMessages.length > 0) {
          dispatch(revokeMessageAttachmentsThunk(truncatedMessages));
        }

        dispatch(
          replaceHistoryFromIndex({
            conversationId: activeRecord.id,
            truncateFromIndex: msgIndex,
            replacementMessages: [updatedUserMsg],
            updatedAt: now,
          }),
        );

        turnConfigRef.current = buildTurnConfig({
          conversationId: activeRecord.id,
          prompt: trimmed,
          mode,
          modelId,
          selectedModel,
          composerMode,
          imageAspectRatio: mode.isImageTurn ? imageAspectRatio : undefined,
          imageSteps: mode.isImageTurn ? imageSteps : undefined,
          webSearchMode,
          attachments: originalMsg.attachments,
          enabledConnectors: enabledConnectorIds,
        });

        await sendMessage({ text: trimmed, messageId });
      } finally {
        submittingRef.current = false;
      }
    },
    [buildTurnConfig, dispatch, getActiveConnectorIds, isBusy, sendMessage, store],
  );

  const regenerateAssistantMessage = useCallback(
    async (assistantMessageId: string) => {
      const state = store.getState();
      if (submittingRef.current || isBusy) return;

      const activeRecord = selectActiveConversationRecord(state);
      if (!activeRecord) return;

      const idx = activeRecord.messageIds.indexOf(assistantMessageId);
      if (idx <= 0) return;

      const messagesById = state.conversations.messagesById;
      const targetAssistantMsg = messagesById[assistantMessageId];
      let userPromptMsg: GeminiMessage | undefined;
      for (let i = idx - 1; i >= 0; i -= 1) {
        const candidateId = activeRecord.messageIds[i];
        const candidate = candidateId ? messagesById[candidateId] : undefined;
        if (candidate?.role === "user") {
          userPromptMsg = candidate;
          break;
        }
      }
      if (!userPromptMsg) return;

      submittingRef.current = true;
      try {
        const { selectedModel, chatModelId, composerMode } = state.composer;
        const isImage =
          isImageMessageOrThread(targetAssistantMsg) ||
          isImageMessageOrThread(userPromptMsg);
        const baseTool = isImage
          ? "create-images"
          : sanitizeToolId(
              targetAssistantMsg?.toolId ?? userPromptMsg.toolId ?? null,
            );
        const mode = resolveTurnMode({
          prompt: userPromptMsg.content,
          baseTool,
          existingProvider: targetAssistantMsg?.webSearch?.provider,
          fallbackToolId:
            targetAssistantMsg?.toolId ?? userPromptMsg.toolId ?? null,
        });
        const resolvedSearchMode =
          targetAssistantMsg?.webSearch?.mode ?? state.composer.webSearchMode;
        const enabledConnectorIds = getActiveConnectorIds();
        const modelId = resolveTurnModelId({
          isImageTurn: mode.isImageTurn,
          isWebSearchTurn: mode.isWebSearchTurn,
          isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
          chatModelId,
        });
        const preservedAspectRatio =
          targetAssistantMsg?.generatedImage?.aspectRatio ??
          state.composer.imageAspectRatio;
        const preservedSteps =
          targetAssistantMsg?.generatedImage?.steps ??
          state.composer.imageSteps;
        const preservedSourceName =
          targetAssistantMsg?.generatedImage?.sourceAttachmentName;
        const parentImageId =
          targetAssistantMsg?.generatedImage?.parentImageId;

        const preservedImage: GeminiGeneratedImage | undefined =
          mode.isImageTurn
            ? createPendingImageState(
                assistantMessageId,
                userPromptMsg.content,
                {
                  aspectRatio: preservedAspectRatio,
                  steps: preservedSteps,
                  parentImageId,
                  sourceAttachmentName: preservedSourceName,
                },
              )
            : undefined;

        dispatch(
          resetAssistantMessageForRegenerate({
            conversationId: activeRecord.id,
            messageId: assistantMessageId,
            singleModelId: modelId,
            generatedImage: preservedImage,
            webSearch: createPendingSearchStateForTurn({
              isResearchPaperTurn: mode.isResearchPaperTurn,
              isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
              isWebSearchTurn: mode.isWebSearchTurn,
              prompt: userPromptMsg.content,
              webSearchMode: resolvedSearchMode,
            }),
          }),
        );

        turnConfigRef.current = buildTurnConfig({
          conversationId: activeRecord.id,
          prompt: userPromptMsg.content,
          mode,
          modelId,
          selectedModel,
          composerMode,
          imageAspectRatio: mode.isImageTurn ? preservedAspectRatio : undefined,
          imageSteps: mode.isImageTurn ? preservedSteps : undefined,
          parentImageId,
          sourceAttachmentName: preservedSourceName,
          webSearchMode: resolvedSearchMode,
          attachments: userPromptMsg.attachments,
          enabledConnectors: enabledConnectorIds,
        });

        await regenerate({ messageId: assistantMessageId });
      } finally {
        submittingRef.current = false;
      }
    },
    [buildTurnConfig, dispatch, getActiveConnectorIds, isBusy, regenerate, store],
  );

  return {
    messages,
    status,
    sendMessage,
    sendPrompt,
    stop,
    editUserMessage,
    regenerateAssistantMessage,
    isPending: isBusy,
    error,
    reset: clearError,
  };
}
