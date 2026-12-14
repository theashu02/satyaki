"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type {
  ChatAgentMode,
  McpConnectionPublic,
  WebSearchMode,
} from "@satyaki/types";
import { getConversationPath } from "@/common/config/routes";
import type {
  GeminiAttachment,
  GeminiConversation,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiToolId,
} from "@/common/types";
import { createEntityId } from "@/common/utils/async";
import { deriveConversationTitle } from "@/common/utils/text";
import { queryKeys } from "@/hooks/queries/keys";
import { finishStream } from "@/store/slices/chatStreamSlice";
import {
  clearAttachments,
  setDraft,
  setIsStreaming as setComposerStreaming,
} from "@/store/slices/composerSlice";
import {
  appendConversationTurn,
  prependConversation,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
} from "@/store/slices/conversations";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import {
  selectActiveConversation,
  selectActiveEditTargetImage,
  selectActiveGem,
  selectIsAnyStreaming,
} from "@/store/selectors";
import { revokeMessageAttachmentsThunk } from "@/store/thunks";
import { setActiveConversationId } from "@/store/slices/workspaceUiSlice";
import { isImageAttachment } from "./attachments";
import {
  buildImageGenerationPrompt,
  buildPendingAssistantMessage,
  buildPromptWithContext,
  cleanSearchQueryText,
  createPendingImageState,
  createPendingWebSearchState,
  isImageMessageOrThread,
  resolveActiveConnectorIds,
  resolveConversationDefaultDocumentId,
  resolveTurnModelId,
} from "./helpers";
import { useChatRunner } from "./useChatRunner";
import { useImageRunner } from "./useImageRunner";

interface TurnDispatchInput {
  prompt: string;
  conversationId: string;
  assistantMessageId: string;
  isImageTurn: boolean;
  isWebSearchTurn: boolean;
  modelId: string;
  imageSteps: number;
  webSearchMode: WebSearchMode;
  attachments?: readonly GeminiAttachment[];
  previousImage?: GeminiGeneratedImage | null;
  activeGem: GeminiGem | null | undefined;
  customInstructions: string;
  toolUsed: GeminiToolId | null;
  enabledConnectors?: readonly string[];
}

export function useChatStream() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const queryClient = useQueryClient();
  const controllerRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);

  const {
    streamIntoMessage,
    isChatPending,
    chatError,
    resetChatMutation,
  } = useChatRunner({ controllerRef, mountedRef });
  const {
    streamImageIntoMessage,
    isImagePending,
    imageError,
    resetImageMutation,
  } = useImageRunner({ controllerRef, mountedRef });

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

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    dispatch(setComposerStreaming(false));
    dispatch(finishStream());
  }, [dispatch]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, []);

  const dispatchTurnStream = useCallback(
    async (input: TurnDispatchInput) => {
      if (input.isImageTurn) {
        const apiPrompt = buildImageGenerationPrompt({
          prompt: input.prompt,
          attachments: input.attachments,
          previousImage: input.previousImage,
        });
        await streamImageIntoMessage({
          prompt: input.prompt,
          apiPrompt,
          steps: input.imageSteps,
          conversationId: input.conversationId,
          assistantMessageId: input.assistantMessageId,
        });
        return;
      }

      const fullPromptForLlm = buildPromptWithContext({
        userContent: input.prompt,
        activeGem: input.activeGem,
        customInstructions: input.customInstructions,
        toolUsed: input.toolUsed,
      });

      const latestState = store.getState();
      const latestPdfWorkspace = latestState.pdfWorkspace;
      const activeConversation = selectActiveConversation(latestState);

      const attachmentIds = (input.attachments ?? [])
        .map((att) => att.documentAttachmentId)
        .filter((id): id is string => Boolean(id));

      const latexWorkspaceDocId =
        latestPdfWorkspace.chatId === input.conversationId
          ? (latestPdfWorkspace.activeDocumentId ?? undefined)
          : undefined;
      const historyLatexDocId =
        resolveConversationDefaultDocumentId(activeConversation);
      const activeLatexDocId = latexWorkspaceDocId ?? historyLatexDocId;

      const activeArtifactId = activeLatexDocId;
      const selectedVersion =
        activeLatexDocId &&
        latexWorkspaceDocId === activeArtifactId &&
        latestPdfWorkspace.activeVersion !== null
          ? latestPdfWorkspace.activeVersion
          : undefined;

      const isPdfTurn =
        input.toolUsed === "pdf" ||
        Boolean(activeArtifactId) ||
        attachmentIds.length > 0;
      const agentMode: ChatAgentMode = isPdfTurn ? "pdf" : "auto";

      await streamIntoMessage({
        prompt: input.prompt,
        conversationId: input.conversationId,
        assistantMessageId: input.assistantMessageId,
        fullPromptForLlm,
        modelId: input.modelId,
        webSearch: input.isWebSearchTurn,
        searchQuery: input.isWebSearchTurn
          ? cleanSearchQueryText(input.prompt) || input.prompt
          : undefined,
        searchMode: input.isWebSearchTurn ? input.webSearchMode : undefined,
        enabledConnectors: input.enabledConnectors,
        activeArtifactId,
        selectedVersion,
        pdfMode: isPdfTurn,
        agentMode,
        attachmentIds,
        requestId: createEntityId("req"),
      });
    },
    [store, streamImageIntoMessage, streamIntoMessage],
  );

  const sendPrompt = useCallback(
    async (overridePrompt?: string, overrideTool?: GeminiToolId | null) => {
      const state = store.getState();
      if (submittingRef.current || selectIsAnyStreaming(state)) {
        return;
      }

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
      const { activeConversationId, isTemporaryMode, activeGemId } =
        state.workspaceUi;
      const activeGem = selectActiveGem(state);
      const editTargetImage = selectActiveEditTargetImage(state);

      const promptText = (overridePrompt ?? draft).trim();
      const toolUsed = overrideTool !== undefined ? overrideTool : activeTool;
      const isImageTurn = toolUsed === "create-images";
      const isWebSearchTurn =
        !isImageTurn &&
        enabledConnectorIds.length === 0 &&
        toolUsed === "web-search";

      if (isImageTurn) {
        if (!promptText) return;
      } else if (!promptText && attachments.length === 0) {
        return;
      }

      submittingRef.current = true;
      try {
        const modelId = resolveTurnModelId({
          isImageTurn,
          isWebSearchTurn,
          chatModelId,
        });
        const userContent =
          promptText || `Attached ${attachments.length} file(s)`;
        const firstImageAttachment = attachments.find(isImageAttachment);
        const isFollowUpEdit =
          isImageTurn && !firstImageAttachment && Boolean(editTargetImage);
        const now = Date.now();
        const userMessage: GeminiMessage = {
          id: createEntityId("msg"),
          role: "user",
          content: userContent,
          createdAt: now,
          modelId: selectedModel,
          composerMode,
          toolId: toolUsed,
          attachments: attachments.length > 0 ? [...attachments] : undefined,
        };

        const assistantMessage = buildPendingAssistantMessage({
          id: createEntityId("msg"),
          prompt: userContent,
          createdAt: now + 1,
          selectedModel,
          composerMode,
          toolId: toolUsed,
          isImageTurn,
          isWebSearchTurn,
          webSearchMode: isWebSearchTurn ? webSearchMode : undefined,
          singleModelId: modelId,
          aspectRatio: isImageTurn ? imageAspectRatio : undefined,
          parentImageId: isFollowUpEdit ? editTargetImage?.id : undefined,
          sourceAttachmentName: isImageTurn
            ? firstImageAttachment?.name
            : undefined,
        });

        let targetConversationId = activeConversationId;
        const createdNewConversation = !targetConversationId;

        if (!targetConversationId) {
          targetConversationId =
            state.composer.pendingPdfChatId ?? createEntityId("conv");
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
            messages: [userMessage, assistantMessage],
          };
          dispatch(prependConversation(newConversation));
          dispatch(setActiveConversationId(targetConversationId));
        } else {
          dispatch(
            appendConversationTurn({
              conversationId: targetConversationId,
              messages: [userMessage, assistantMessage],
              updatedAt: now,
            }),
          );
        }

        if (overridePrompt === undefined) {
          dispatch(setDraft(""));
        }
        dispatch(clearAttachments());

        if (createdNewConversation && !isTemporaryMode && mountedRef.current) {
          router.push(getConversationPath(targetConversationId));
        }

        await dispatchTurnStream({
          prompt: userContent,
          conversationId: targetConversationId,
          assistantMessageId: assistantMessage.id,
          isImageTurn,
          isWebSearchTurn,
          modelId,
          imageSteps,
          webSearchMode,
          attachments,
          previousImage: isFollowUpEdit ? editTargetImage : null,
          activeGem,
          customInstructions: state.conversations.settings.customInstructions,
          toolUsed,
          enabledConnectors: enabledConnectorIds,
        });
      } finally {
        submittingRef.current = false;
      }
    },
    [dispatch, dispatchTurnStream, getActiveConnectorIds, router, store],
  );

  const editUserMessage = useCallback(
    async (messageId: string, newContent: string) => {
      const state = store.getState();
      if (submittingRef.current || selectIsAnyStreaming(state)) return;

      const activeConversation = selectActiveConversation(state);
      if (!activeConversation) return;

      const msgIndex = activeConversation.messages.findIndex(
        (m) => m.id === messageId,
      );
      if (msgIndex === -1) return;

      submittingRef.current = true;
      try {
        const originalMsg = activeConversation.messages[msgIndex]!;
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
        const activeGem = selectActiveGem(state);
        const effectiveTool = originalMsg.toolId ?? activeTool;
        const isImageTurn = effectiveTool === "create-images";
        const isWebSearchTurn = !isImageTurn && effectiveTool === "web-search";
        const modelId = resolveTurnModelId({
          isImageTurn,
          isWebSearchTurn,
          chatModelId,
        });
        const now = Date.now();
        const updatedUserMsg: GeminiMessage = {
          ...originalMsg,
          content: newContent,
          createdAt: now,
        };
        const assistantMsg = buildPendingAssistantMessage({
          id: createEntityId("msg"),
          prompt: newContent,
          createdAt: now + 1,
          selectedModel,
          composerMode,
          toolId: effectiveTool,
          isImageTurn,
          isWebSearchTurn,
          webSearchMode: isWebSearchTurn ? webSearchMode : undefined,
          singleModelId: modelId,
          aspectRatio: isImageTurn ? imageAspectRatio : undefined,
        });

        dispatch(
          revokeMessageAttachmentsThunk(
            activeConversation.messages.slice(msgIndex + 1),
          ),
        );
        dispatch(
          replaceHistoryFromIndex({
            conversationId: activeConversation.id,
            truncateFromIndex: msgIndex,
            replacementMessages: [updatedUserMsg, assistantMsg],
            updatedAt: now,
          }),
        );

        await dispatchTurnStream({
          prompt: newContent,
          conversationId: activeConversation.id,
          assistantMessageId: assistantMsg.id,
          isImageTurn,
          isWebSearchTurn,
          modelId,
          imageSteps,
          webSearchMode,
          attachments: originalMsg.attachments,
          activeGem,
          customInstructions: state.conversations.settings.customInstructions,
          toolUsed: effectiveTool,
          enabledConnectors: enabledConnectorIds,
        });
      } finally {
        submittingRef.current = false;
      }
    },
    [dispatch, dispatchTurnStream, getActiveConnectorIds, store],
  );

  const regenerateAssistantMessage = useCallback(
    async (assistantMessageId: string) => {
      const state = store.getState();
      if (submittingRef.current || selectIsAnyStreaming(state)) return;

      const activeConversation = selectActiveConversation(state);
      if (!activeConversation) return;

      const idx = activeConversation.messages.findIndex(
        (m) => m.id === assistantMessageId,
      );
      if (idx <= 0) return;

      const targetAssistantMsg = activeConversation.messages[idx];
      const userPromptMsg = [...activeConversation.messages.slice(0, idx)]
        .reverse()
        .find((m) => m.role === "user");
      if (!userPromptMsg) return;

      submittingRef.current = true;
      try {
        const { chatModelId } = state.composer;
        const activeGem = selectActiveGem(state);
        const isImageTurn =
          isImageMessageOrThread(targetAssistantMsg) ||
          isImageMessageOrThread(userPromptMsg);
        const isWebSearchTurn =
          !isImageTurn &&
          (targetAssistantMsg?.toolId === "web-search" ||
            userPromptMsg.toolId === "web-search" ||
            Boolean(targetAssistantMsg?.webSearch));
        const effectiveTool: GeminiToolId | null = isImageTurn
          ? "create-images"
          : isWebSearchTurn
            ? "web-search"
            : (targetAssistantMsg?.toolId ?? userPromptMsg.toolId ?? null);
        const resolvedSearchMode =
          targetAssistantMsg?.webSearch?.mode ?? state.composer.webSearchMode;
        const enabledConnectorIds = getActiveConnectorIds();
        const modelId = resolveTurnModelId({
          isImageTurn,
          isWebSearchTurn,
          chatModelId,
        });

        const preservedAspectRatio =
          targetAssistantMsg?.generatedImage?.aspectRatio ??
          state.composer.imageAspectRatio;
        const parentImageId = targetAssistantMsg?.generatedImage?.parentImageId;
        const previousCompletedImage = parentImageId
          ? (activeConversation.messages
              .slice(0, idx)
              .find((m) => m.generatedImage?.id === parentImageId)
              ?.generatedImage ?? null)
          : null;

        dispatch(
          resetAssistantMessageForRegenerate({
            conversationId: activeConversation.id,
            messageId: assistantMessageId,
            singleModelId: modelId,
            generatedImage: isImageTurn
              ? createPendingImageState(
                  assistantMessageId,
                  userPromptMsg.content,
                  {
                    aspectRatio: preservedAspectRatio,
                    parentImageId,
                    sourceAttachmentName:
                      targetAssistantMsg?.generatedImage?.sourceAttachmentName,
                  },
                )
              : undefined,
            webSearch: isWebSearchTurn
              ? createPendingWebSearchState(resolvedSearchMode)
              : undefined,
          }),
        );

        await dispatchTurnStream({
          prompt: userPromptMsg.content,
          conversationId: activeConversation.id,
          assistantMessageId,
          isImageTurn,
          isWebSearchTurn,
          modelId,
          imageSteps: state.composer.imageSteps,
          webSearchMode: resolvedSearchMode,
          attachments: userPromptMsg.attachments,
          previousImage: previousCompletedImage,
          activeGem,
          customInstructions: state.conversations.settings.customInstructions,
          toolUsed: effectiveTool,
          enabledConnectors: enabledConnectorIds,
        });
      } finally {
        submittingRef.current = false;
      }
    },
    [dispatch, dispatchTurnStream, getActiveConnectorIds, store],
  );

  const reset = useCallback(() => {
    resetChatMutation();
    resetImageMutation();
  }, [resetChatMutation, resetImageMutation]);

  return {
    sendPrompt,
    stop,
    editUserMessage,
    regenerateAssistantMessage,
    isPending: isChatPending || isImagePending,
    error: chatError ?? imageError,
    reset,
  };
}
