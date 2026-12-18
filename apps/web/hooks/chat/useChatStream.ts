"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type {
  McpConnectionPublic,
  WebSearchMode,
} from "@satyaki/types";
import {
  cleanResearchPaperQuery,
  createEntityId,
  deriveConversationTitle,
  FIRECRAWL_RESEARCH_PROVIDER,
  getConversationPath,
  hasResearchPaperMention,
  type GeminiAttachment,
  type GeminiConversation,
  type GeminiGem,
  type GeminiGeneratedImage,
  type GeminiMessage,
  type GeminiToolId,
} from "@/common";
import { queryKeys } from "@/hooks/queries";
import {
  appendConversationTurn,
  finishStream,
  prependConversation,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
  revokeMessageAttachmentsThunk,
  selectActiveConversation,
  selectActiveEditTargetImage,
  selectActiveGem,
  selectIsAnyStreaming,
  setActiveConversationId,
  setDraft,
  setIsStreaming as setComposerStreaming,
  clearAttachments,
} from "@/store";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { isImageAttachment } from "./attachments";
import {
  buildImageGenerationPrompt,
  buildPendingAssistantMessage,
  buildPromptWithContext,
  cleanSearchQueryText,
  createPendingImageState,
  createPendingResearchPaperState,
  createPendingWebSearchState,
  isImageMessageOrThread,
  resolveActiveConnectorIds,
  resolveTurnModelId,
  sanitizeToolId,
} from "./helpers";
import { useChatRunner } from "./useChatRunner";
import { useImageRunner } from "./useImageRunner";

interface TurnDispatchInput {
  prompt: string;
  conversationId: string;
  assistantMessageId: string;
  isImageTurn: boolean;
  isWebSearchTurn: boolean;
  isResearchPaperTurn: boolean;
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

      const attachmentIds = (input.attachments ?? [])
        .map((att) => att.documentAttachmentId)
        .filter((id): id is string => Boolean(id));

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
        researchPaper: input.isResearchPaperTurn,
        researchQuery: input.isResearchPaperTurn
          ? cleanResearchPaperQuery(input.prompt) || input.prompt
          : undefined,
        enabledConnectors: input.enabledConnectors,
        attachmentIds,
        requestId: createEntityId("req"),
      });
    },
    [streamImageIntoMessage, streamIntoMessage],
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
      const baseToolUsed =
        overrideTool !== undefined ? overrideTool : activeTool;
      const isImageTurn = baseToolUsed === "create-images";
      const hasPaperMention =
        !isImageTurn && hasResearchPaperMention(promptText);
      const toolUsed: GeminiToolId | null = hasPaperMention
        ? "research-paper"
        : baseToolUsed;
      const isResearchPaperTurn =
        !isImageTurn && (toolUsed === "research-paper" || hasPaperMention);
      const isWebSearchTurn =
        !isImageTurn &&
        !isResearchPaperTurn &&
        enabledConnectorIds.length === 0 &&
        toolUsed === "web-search";

      if (isImageTurn) {
        if (!promptText) return;
      } else if (isResearchPaperTurn) {
        if (!cleanResearchPaperQuery(promptText)) return;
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
          isResearchPaperTurn,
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
          isResearchPaperTurn,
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
        const baseEffectiveTool =
          sanitizeToolId(originalMsg.toolId) ?? activeTool;
        const isImageTurn = baseEffectiveTool === "create-images";
        const hasPaperMention =
          !isImageTurn && hasResearchPaperMention(newContent);
        const effectiveTool: GeminiToolId | null = hasPaperMention
          ? "research-paper"
          : baseEffectiveTool;
        const isResearchPaperTurn =
          !isImageTurn &&
          (effectiveTool === "research-paper" || hasPaperMention);
        const isWebSearchTurn =
          !isImageTurn &&
          !isResearchPaperTurn &&
          effectiveTool === "web-search";
        const modelId = resolveTurnModelId({
          isImageTurn,
          isWebSearchTurn,
          chatModelId,
        });
        const now = Date.now();
        const updatedUserMsg: GeminiMessage = {
          ...originalMsg,
          content: newContent,
          toolId: effectiveTool,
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
          isResearchPaperTurn,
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
          isResearchPaperTurn,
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
        const isResearchPaperTurn =
          !isImageTurn &&
          (targetAssistantMsg?.toolId === "research-paper" ||
            userPromptMsg.toolId === "research-paper" ||
            targetAssistantMsg?.webSearch?.provider ===
              FIRECRAWL_RESEARCH_PROVIDER ||
            hasResearchPaperMention(userPromptMsg.content));
        const isWebSearchTurn =
          !isImageTurn &&
          !isResearchPaperTurn &&
          (targetAssistantMsg?.toolId === "web-search" ||
            userPromptMsg.toolId === "web-search" ||
            Boolean(
              targetAssistantMsg?.webSearch &&
                targetAssistantMsg.webSearch.provider !== "firecrawl" &&
                targetAssistantMsg.webSearch.provider !==
                  FIRECRAWL_RESEARCH_PROVIDER,
            ));
        const effectiveTool: GeminiToolId | null = isImageTurn
          ? "create-images"
          : isResearchPaperTurn
            ? "research-paper"
            : isWebSearchTurn
              ? "web-search"
              : sanitizeToolId(
                  targetAssistantMsg?.toolId ?? userPromptMsg.toolId ?? null,
                );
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
            webSearch: isResearchPaperTurn
              ? createPendingResearchPaperState(userPromptMsg.content)
              : isWebSearchTurn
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
          isResearchPaperTurn,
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
