"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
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
  createPendingSearchStateForTurn,
  isImageMessageOrThread,
  resolveActiveConnectorIds,
  resolveTurnMode,
  resolveTurnModelId,
  sanitizeToolId,
  type ResolvedTurnMode,
} from "./helpers";
import { useChatRunner } from "./useChatRunner";
import { useImageRunner } from "./useImageRunner";

interface TurnDispatchInput {
  prompt: string;
  conversationId: string;
  assistantMessageId: string;
  mode: ResolvedTurnMode;
  modelId: string;
  imageSteps: number;
  imageAspectRatio?: ImageAspectRatio;
  imageSeed?: number;
  sourceImageName?: string;
  webSearchMode: WebSearchMode;
  attachments?: readonly GeminiAttachment[];
  previousImage?: GeminiGeneratedImage | null;
  activeGem: GeminiGem | null | undefined;
  customInstructions: string;
  enabledConnectors?: readonly string[];
}

function hasValidPromptForTurn(
  promptText: string,
  mode: ResolvedTurnMode,
  attachmentCount: number,
): boolean {
  if (mode.isImageTurn) return promptText.length > 0;
  if (mode.isResearchPaperTurn) return cleanResearchPaperQuery(promptText).length > 0;
  if (mode.isDeveloperSearchTurn) return cleanDeveloperQuery(promptText).length > 0;
  return promptText.length > 0 || attachmentCount > 0;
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
      if (input.mode.isImageTurn) {
        const apiPrompt = buildImageGenerationPrompt({
          prompt: input.prompt,
          attachments: input.attachments,
          previousImage: input.previousImage,
        });
        await streamImageIntoMessage({
          prompt: input.prompt,
          apiPrompt,
          steps: input.imageSteps,
          aspectRatio: input.imageAspectRatio,
          seed: input.imageSeed,
          sourceImageName: input.sourceImageName,
          conversationId: input.conversationId,
          assistantMessageId: input.assistantMessageId,
        });
        return;
      }

      const fullPromptForLlm = buildPromptWithContext({
        userContent: input.prompt,
        activeGem: input.activeGem,
        customInstructions: input.customInstructions,
        toolUsed: input.mode.toolUsed,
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
        webSearch: input.mode.isWebSearchTurn,
        searchQuery: input.mode.isWebSearchTurn
          ? cleanSearchQueryText(input.prompt) || input.prompt
          : undefined,
        searchMode: input.mode.isWebSearchTurn ? input.webSearchMode : undefined,
        researchPaper: input.mode.isResearchPaperTurn,
        researchQuery: input.mode.isResearchPaperTurn
          ? cleanResearchPaperQuery(input.prompt) || input.prompt
          : undefined,
        developerSearch: input.mode.isDeveloperSearchTurn,
        developerQuery: input.mode.isDeveloperSearchTurn
          ? cleanDeveloperQuery(input.prompt) || input.prompt
          : undefined,
        enabledConnectors: input.mode.isIndexTurn
          ? undefined
          : input.enabledConnectors,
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
        const userMessage: GeminiMessage = {
          id: createEntityId("msg"),
          role: "user",
          content: userContent,
          createdAt: now,
          modelId: selectedModel,
          composerMode,
          toolId: mode.toolUsed,
          attachments: attachments.length > 0 ? [...attachments] : undefined,
        };

        const assistantMessage = buildPendingAssistantMessage({
          id: createEntityId("msg"),
          prompt: userContent,
          createdAt: now + 1,
          selectedModel,
          composerMode,
          toolId: mode.toolUsed,
          isImageTurn: mode.isImageTurn,
          isWebSearchTurn: mode.isWebSearchTurn,
          isResearchPaperTurn: mode.isResearchPaperTurn,
          isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
          webSearchMode: mode.isWebSearchTurn ? webSearchMode : undefined,
          singleModelId: modelId,
          aspectRatio: mode.isImageTurn ? imageAspectRatio : undefined,
          imageSteps: mode.isImageTurn ? imageSteps : undefined,
          parentImageId: isFollowUpEdit ? editTargetImage?.id : undefined,
          sourceAttachmentName: mode.isImageTurn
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
          mode,
          modelId,
          imageSteps,
          imageAspectRatio: mode.isImageTurn ? imageAspectRatio : undefined,
          sourceImageName: mode.isImageTurn
            ? firstImageAttachment?.name
            : undefined,
          webSearchMode,
          attachments,
          previousImage: isFollowUpEdit ? editTargetImage : null,
          activeGem,
          customInstructions: state.conversations.settings.customInstructions,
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
        const modelId = resolveTurnModelId({
          isImageTurn: mode.isImageTurn,
          isWebSearchTurn: mode.isWebSearchTurn,
          isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
          chatModelId,
        });
        const now = Date.now();
        const updatedUserMsg: GeminiMessage = {
          ...originalMsg,
          content: newContent,
          toolId: mode.toolUsed,
          createdAt: now,
        };
        const prevAssistantAfterUser =
          activeConversation.messages[msgIndex + 1]?.role === "assistant"
            ? activeConversation.messages[msgIndex + 1]
            : undefined;
        const firstOriginalImageAttachment =
          originalMsg.attachments?.find(isImageAttachment);
        const preservedParentImageId =
          prevAssistantAfterUser?.generatedImage?.parentImageId;
        const previousCompletedForEdit = preservedParentImageId
          ? (activeConversation.messages
              .slice(0, msgIndex)
              .find((m) => m.generatedImage?.id === preservedParentImageId)
              ?.generatedImage ?? null)
          : null;
        const preservedSourceName =
          prevAssistantAfterUser?.generatedImage?.sourceAttachmentName ??
          firstOriginalImageAttachment?.name;
        const preservedEditAspectRatio =
          prevAssistantAfterUser?.generatedImage?.aspectRatio ??
          imageAspectRatio;
        const preservedEditSteps =
          prevAssistantAfterUser?.generatedImage?.steps ?? imageSteps;

        const assistantMsg = buildPendingAssistantMessage({
          id: createEntityId("msg"),
          prompt: newContent,
          createdAt: now + 1,
          selectedModel,
          composerMode,
          toolId: mode.toolUsed,
          isImageTurn: mode.isImageTurn,
          isWebSearchTurn: mode.isWebSearchTurn,
          isResearchPaperTurn: mode.isResearchPaperTurn,
          isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
          webSearchMode: mode.isWebSearchTurn ? webSearchMode : undefined,
          singleModelId: modelId,
          aspectRatio: mode.isImageTurn ? preservedEditAspectRatio : undefined,
          imageSteps: mode.isImageTurn ? preservedEditSteps : undefined,
          parentImageId: mode.isImageTurn ? preservedParentImageId : undefined,
          sourceAttachmentName: mode.isImageTurn
            ? preservedSourceName
            : undefined,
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
          mode,
          modelId,
          imageSteps: preservedEditSteps,
          imageAspectRatio: mode.isImageTurn
            ? preservedEditAspectRatio
            : undefined,
          sourceImageName: mode.isImageTurn ? preservedSourceName : undefined,
          webSearchMode,
          attachments: originalMsg.attachments,
          previousImage: previousCompletedForEdit,
          activeGem,
          customInstructions: state.conversations.settings.customInstructions,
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
      let userPromptMsg: GeminiMessage | undefined;
      for (let i = idx - 1; i >= 0; i -= 1) {
        const candidate = activeConversation.messages[i];
        if (candidate?.role === "user") {
          userPromptMsg = candidate;
          break;
        }
      }
      if (!userPromptMsg) return;

      submittingRef.current = true;
      try {
        const { chatModelId } = state.composer;
        const activeGem = selectActiveGem(state);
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
            generatedImage: mode.isImageTurn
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
              : undefined,
            webSearch: createPendingSearchStateForTurn({
              isResearchPaperTurn: mode.isResearchPaperTurn,
              isDeveloperSearchTurn: mode.isDeveloperSearchTurn,
              isWebSearchTurn: mode.isWebSearchTurn,
              prompt: userPromptMsg.content,
              webSearchMode: resolvedSearchMode,
            }),
          }),
        );

        await dispatchTurnStream({
          prompt: userPromptMsg.content,
          conversationId: activeConversation.id,
          assistantMessageId,
          mode,
          modelId,
          imageSteps: preservedSteps,
          imageAspectRatio: mode.isImageTurn ? preservedAspectRatio : undefined,
          sourceImageName: mode.isImageTurn ? preservedSourceName : undefined,
          webSearchMode: resolvedSearchMode,
          attachments: userPromptMsg.attachments,
          previousImage: previousCompletedImage,
          activeGem,
          customInstructions: state.conversations.settings.customInstructions,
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
