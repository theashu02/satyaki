"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { isTextUIPart } from "ai";
import type { McpConnectionPublic } from "@satyaki/types";
import {
  createEntityId,
  deriveConversationTitle,
  getConversationPath,
  type GeminiMessage,
  type GeminiToolId,
} from "@/common";
import { KNOWLEDGE_BASE_USER_ID } from "@/components/gemini/knowledge-base/constants";
import { createEdenChatTransport, type KnowledgeBaseQueryRequestBody } from "@/lib/api/chat";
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
  createPendingImageState,
  createPendingSearchStateForTurn,
  isImageMessageOrThread,
  sanitizeToolId,
} from "./helpers";
import { LiveMessagesStore } from "./liveMessagesStore";
import {
  findPrecedingUserMessage,
  mapUIMessagesToGeminiMessages,
  prepareTurnSubmission,
  type ActiveTurnTransportConfig,
} from "./turnConfig";
import {
  isImageToolPart,
  toWorkspaceUIMessage,
  type WorkspaceUIMessage,
  type WorkspaceUIMessagePart,
} from "./uiMessageParts";

function toKnowledgeBaseMessages(
  messages: readonly WorkspaceUIMessage[],
): KnowledgeBaseQueryRequestBody["messages"] {
  return messages.flatMap((message) => {
    const content = message.parts
      .filter(isTextUIPart)
      .map((part) => part.text)
      .join("")
      .trim();
    return content ? [{ role: message.role, content }] : [];
  });
}

export function useChatStream() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const queryClient = useQueryClient();

  const activeConversationId = useAppSelector((s) => s.workspaceUi.activeConversationId);
  const pendingPdfChatId = useAppSelector((s) => s.composer.pendingPdfChatId);
  const [draftChatId, setDraftChatId] = useState(() => createEntityId("conv"));
  const effectiveChatId = activeConversationId ?? pendingPdfChatId ?? draftChatId;

  const liveStore = useMemo(() => new LiveMessagesStore(), []);
  const turnConfigRef = useRef<ActiveTurnTransportConfig | null>(null);
  const hydratedConvIdRef = useRef<string | null>(null);
  const lastPartsByIdRef = useRef(new Map<string, readonly WorkspaceUIMessagePart[]>());
  const latestMessagesRef = useRef<readonly WorkspaceUIMessage[]>([]);
  const lastCommittedCountRef = useRef(0);
  const dirtySearchSyncRef = useRef(false);
  const submittingRef = useRef(false);

  const commitMessagesToRedux = useCallback(
    (params: {
      messages: readonly WorkspaceUIMessage[];
      isBusy: boolean;
      error?: Error;
      markUpdated?: boolean;
    }) => {
      const state = store.getState();
      const cfg = turnConfigRef.current;
      const targetConvId = state.workspaceUi.activeConversationId ?? cfg?.conversationId ?? null;
      if (!targetConvId || params.messages.length === 0 || !state.conversations.byId[targetConvId]) {
        return;
      }

      const baseNow = Date.now();
      const { mapped, consumedPendingAttachments } = mapUIMessagesToGeminiMessages({
        messages: params.messages,
        existingById: state.conversations.messagesById,
        lastPartsById: lastPartsByIdRef.current,
        cfg,
        isBusy: params.isBusy,
        error: params.error,
        baseNow,
      });

      if (consumedPendingAttachments && cfg) cfg.pendingAttachments = undefined;
      dispatch(
        syncConversationUIMessages({
          conversationId: targetConvId,
          messages: mapped,
          ...(params.markUpdated ? { updatedAt: baseNow } : {}),
        }),
      );
    },
    [dispatch, store],
  );

  const transport = useMemo(
    () =>
      createEdenChatTransport<WorkspaceUIMessage>(({ chatId, messages }) => {
        const cfg = turnConfigRef.current;
        const state = store.getState();
        const conv = state.conversations.byId[chatId];
        if (conv?.isKnowledgeBase) {
          return {
            kind: "knowledge-base",
            body: {
              userId: KNOWLEDGE_BASE_USER_ID,
              messages: toKnowledgeBaseMessages(messages),
              enableVision: state.composer.knowledgeBaseVision,
              retrievalMode: state.composer.knowledgeBaseRetrievalMode,
              ...(cfg?.chatBody?.model ? { modelId: cfg.chatBody.model } : {}),
            },
          };
        }
        if (cfg?.isImageTurn) {
          const aspectRatio = cfg.turnMeta.aspectRatio;
          return {
            kind: "image",
            body: { id: chatId, sessionId: chatId, messages, ...(aspectRatio ? { aspectRatio } : {}) },
          };
        }
        return {
          kind: "chat",
          headers: cfg?.requestId ? { "Idempotency-Key": cfg.requestId } : undefined,
          body: { id: chatId, chatId, messages, ...(cfg?.chatBody ?? {}) },
        };
      }),
    [store],
  );

  const { messages, setMessages, sendMessage, regenerate, stop: stopChat, status, error, clearError } =
    useChat<WorkspaceUIMessage>({
      id: effectiveChatId,
      transport,
      throttle: 24,
      onData: (dataPart) => {
        if (dataPart.type === "data-search-results") {
          dirtySearchSyncRef.current = true;
          dispatch(setSourcesPanelCollapsed(false));
        }
      },
      onFinish: ({ message, isAbort, isError }) => {
        if (isAbort || isError) return;
        const hasCompletedImage = message.parts.some(
          (part) => isImageToolPart(part) && part.state === "output-available",
        );
        if (hasCompletedImage) {
          dispatch(setUnlinkedEditConversationId(null));
          void queryClient.invalidateQueries({ queryKey: [...queryKeys.images.all, "list"] });
        }
      },
    });

  const isBusy = status === "submitted" || status === "streaming";

  useEffect(() => {
    latestMessagesRef.current = messages;
    liveStore.publish(messages);

    if (messages.length === 0) {
      lastCommittedCountRef.current = 0;
      return;
    }

    const countChanged = messages.length !== lastCommittedCountRef.current;
    if (!isBusy || countChanged || dirtySearchSyncRef.current) {
      dirtySearchSyncRef.current = false;
      lastCommittedCountRef.current = messages.length;
      commitMessagesToRedux({
        messages,
        isBusy,
        error: status === "error" ? error : undefined,
        markUpdated: status === "ready" || status === "error",
      });
    }
  }, [commitMessagesToRedux, error, isBusy, liveStore, messages, status]);

  useEffect(() => {
    dispatch(setComposerStreaming(isBusy));
  }, [dispatch, isBusy]);

  useEffect(() => registerStoreAbortHandler(store, () => void stopChat()), [stopChat, store]);

  useEffect(() => {
    if (!activeConversationId) {
      if (hydratedConvIdRef.current !== null) {
        hydratedConvIdRef.current = null;
        turnConfigRef.current = null;
        lastPartsByIdRef.current.clear();
        lastCommittedCountRef.current = 0;
        setDraftChatId(createEntityId("conv"));
        setMessages([]);
      }
      return;
    }

    if (hydratedConvIdRef.current === activeConversationId) return;
    hydratedConvIdRef.current = activeConversationId;
    lastPartsByIdRef.current.clear();

    const { byId, messagesById } = store.getState().conversations;
    const record = byId[activeConversationId];
    const storedMessages: WorkspaceUIMessage[] = [];
    if (record) {
      for (const id of record.messageIds) {
        const msg = messagesById[id];
        if (msg) storedMessages.push(toWorkspaceUIMessage(msg));
      }
    }

    lastCommittedCountRef.current = storedMessages.length;
    setMessages(storedMessages);
  }, [activeConversationId, setMessages, store]);

  const getCachedConnectors = useCallback(
    () => queryClient.getQueryData<McpConnectionPublic[]>(queryKeys.connectors.list()) ?? [],
    [queryClient],
  );

  const runExclusiveTurn = useCallback(
    async (task: () => Promise<void>) => {
      if (submittingRef.current || isBusy) return;
      submittingRef.current = true;
      try {
        await task();
      } finally {
        submittingRef.current = false;
      }
    },
    [isBusy],
  );

  const stop = useCallback(() => {
    void stopChat();
    commitMessagesToRedux({ messages: latestMessagesRef.current, isBusy: false, markUpdated: true });
    dispatch(setComposerStreaming(false));
  }, [commitMessagesToRedux, dispatch, stopChat]);

  const sendPrompt = useCallback(
    (overridePrompt?: string, overrideTool?: GeminiToolId | null) =>
      runExclusiveTurn(async () => {
        const state = store.getState();
        const { activeTool, draft, attachments, composerMode } = state.composer;
        const { activeConversationId: currentConvId, isTemporaryMode, activeGemId } = state.workspaceUi;
        const promptText = (overridePrompt ?? draft).trim();
        const userContent = promptText || `Attached ${attachments.length} file(s)`;
        const targetConversationId = currentConvId ?? effectiveChatId;

        const prepared = prepareTurnSubmission(state, {
          conversationId: targetConversationId,
          prompt: promptText,
          fallbackPrompt: userContent,
          baseTool: overrideTool !== undefined ? overrideTool : activeTool,
          configuredConnectors: getCachedConnectors(),
          attachmentCount: attachments.length,
          attachments,
          pendingAttachments: attachments.length > 0 ? [...attachments] : undefined,
          editTargetImageId: selectActiveEditTargetImage(state)?.id,
          sourceAttachmentName: attachments.find(isImageAttachment)?.name,
        });
        if (!prepared) return;

        if (!currentConvId) {
          hydratedConvIdRef.current = targetConversationId;
          dispatch(
            prependConversation({
              id: targetConversationId,
              title: isTemporaryMode ? "Temporary chat" : deriveConversationTitle(userContent),
              updatedAt: Date.now(),
              pinned: false,
              isTemporary: isTemporaryMode,
              isTask: composerMode === "task",
              gemId: activeGemId,
              messages: [],
            }),
          );
          dispatch(setActiveConversationId(targetConversationId));
        }

        if (overridePrompt === undefined) dispatch(setDraft(""));
        dispatch(clearAttachments());
        if (!currentConvId && !isTemporaryMode) {
          router.push(getConversationPath(targetConversationId));
        }

        turnConfigRef.current = prepared.transportConfig;
        const outgoingText = prepared.mode.isImageTurn
          ? buildImageGenerationPrompt({ prompt: userContent, attachments, previousImage: null })
          : userContent;
        await sendMessage({ text: outgoingText });
      }),
    [dispatch, effectiveChatId, getCachedConnectors, router, runExclusiveTurn, sendMessage, store],
  );

  const editUserMessage = useCallback(
    (messageId: string, newContent: string) =>
      runExclusiveTurn(async () => {
        const state = store.getState();
        const activeRecord = selectActiveConversationRecord(state);
        if (!activeRecord) return;
        const msgIndex = activeRecord.messageIds.indexOf(messageId);
        const originalMsg = state.conversations.messagesById[messageId];
        if (msgIndex === -1 || !originalMsg) return;

        const trimmed = newContent.trim();
        const prepared = prepareTurnSubmission(state, {
          conversationId: activeRecord.id,
          prompt: trimmed,
          baseTool: sanitizeToolId(originalMsg.toolId) ?? state.composer.activeTool,
          configuredConnectors: getCachedConnectors(),
          attachmentCount: originalMsg.attachments?.length ?? 0,
          attachments: originalMsg.attachments,
        });
        if (!prepared) return;

        const truncated: GeminiMessage[] = [];
        for (let i = msgIndex + 1; i < activeRecord.messageIds.length; i += 1) {
          const id = activeRecord.messageIds[i];
          const msg = id ? state.conversations.messagesById[id] : undefined;
          if (msg) truncated.push(msg);
        }
        if (truncated.length > 0) dispatch(revokeMessageAttachmentsThunk(truncated));

        const now = Date.now();
        lastPartsByIdRef.current.clear();
        dispatch(
          replaceHistoryFromIndex({
            conversationId: activeRecord.id,
            truncateFromIndex: msgIndex,
            replacementMessages: [
              {
                ...originalMsg,
                content: trimmed,
                parts: [{ type: "text", text: trimmed }],
                toolId: prepared.mode.toolUsed,
                createdAt: now,
              },
            ],
            updatedAt: now,
          }),
        );

        turnConfigRef.current = prepared.transportConfig;
        await sendMessage({ text: trimmed, messageId });
      }),
    [dispatch, getCachedConnectors, runExclusiveTurn, sendMessage, store],
  );

  const regenerateAssistantMessage = useCallback(
    (assistantMessageId: string) =>
      runExclusiveTurn(async () => {
        const state = store.getState();
        const activeRecord = selectActiveConversationRecord(state);
        if (!activeRecord) return;
        const idx = activeRecord.messageIds.indexOf(assistantMessageId);
        if (idx <= 0) return;

        const targetMsg = state.conversations.messagesById[assistantMessageId];
        const userPromptMsg = findPrecedingUserMessage(
          activeRecord.messageIds,
          state.conversations.messagesById,
          idx,
        );
        if (!userPromptMsg) return;

        const isImage = isImageMessageOrThread(targetMsg) || isImageMessageOrThread(userPromptMsg);
        const webSearchMode = targetMsg?.webSearch?.mode ?? state.composer.webSearchMode;

        const prepared = prepareTurnSubmission(state, {
          conversationId: activeRecord.id,
          prompt: userPromptMsg.content,
          baseTool: isImage
            ? "create-images"
            : sanitizeToolId(targetMsg?.toolId ?? userPromptMsg.toolId ?? null),
          existingProvider: targetMsg?.webSearch?.provider,
          fallbackToolId: targetMsg?.toolId ?? userPromptMsg.toolId ?? null,
          checkConnectors: false,
          configuredConnectors: getCachedConnectors(),
          attachmentCount: userPromptMsg.attachments?.length ?? 0,
          attachments: userPromptMsg.attachments,
          existingImage: targetMsg?.generatedImage,
          webSearchMode,
        });
        if (!prepared) return;

        const meta = prepared.transportConfig.turnMeta;
        lastPartsByIdRef.current.delete(assistantMessageId);
        dispatch(
          resetAssistantMessageForRegenerate({
            conversationId: activeRecord.id,
            messageId: assistantMessageId,
            singleModelId: prepared.modelId,
            generatedImage: prepared.mode.isImageTurn
              ? createPendingImageState(assistantMessageId, userPromptMsg.content, {
                  aspectRatio: meta.aspectRatio,
                  steps: meta.imageSteps,
                  parentImageId: meta.parentImageId,
                  sourceAttachmentName: meta.sourceAttachmentName,
                })
              : undefined,
            webSearch: createPendingSearchStateForTurn({
              isResearchPaperTurn: prepared.mode.isResearchPaperTurn,
              isDeveloperSearchTurn: prepared.mode.isDeveloperSearchTurn,
              isWebSearchTurn: prepared.mode.isWebSearchTurn,
              prompt: userPromptMsg.content,
              webSearchMode,
            }),
          }),
        );

        turnConfigRef.current = prepared.transportConfig;
        await regenerate({ messageId: assistantMessageId });
      }),
    [dispatch, getCachedConnectors, regenerate, runExclusiveTurn, store],
  );

  return {
    liveStore,
    status,
    error,
    sendMessage,
    sendPrompt,
    stop,
    editUserMessage,
    regenerateAssistantMessage,
    isPending: isBusy,
    reset: clearError,
  };
}
