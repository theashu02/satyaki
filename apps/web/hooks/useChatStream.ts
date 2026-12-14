"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import { deriveConversationTitle } from "@/lib/gemini/textTransform";
import { getConversationPath } from "@/lib/routes";
import { registerStoreAbortHandler } from "@/store";
import {
  clearAttachments,
  setDraft,
  setIsStreaming as setComposerStreaming,
  setUnlinkedEditConversationId,
} from "@/store/composerSlice";
import {
  appendAssistantDelta,
  appendConversationTurn,
  applyAssistantImageEvent,
  finalizeAssistantMessage,
  prependConversation,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
  setAssistantDocumentStatus,
  setAssistantImageError,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  upsertAssistantDocumentArtifact,
  upsertAssistantMcpToolCall,
} from "@/store/conversationsSlice";
import { setActivePdfVersion } from "@/store/pdfWorkspaceSlice";
import {
  selectActiveConversation,
  selectActiveEditTargetImage,
  selectActiveGem,
  selectIsAnyStreaming,
} from "@/store/selectors";
import { revokeMessageAttachmentsThunk } from "@/store/workspaceThunks";
import { setActiveConversationId } from "@/store/workspaceUiSlice";
import type {
  ChatAgentMode,
  McpConnectionPublic,
  WebSearchMode,
} from "@satyaki/types";
import type {
  GeminiAttachment,
  GeminiConversation,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiToolId,
} from "@/types/gemini";
import {
  finishStream,
  setDocumentStatus,
  setModelDone,
  setModelError,
  setModelFirstToken,
  setWebSearchResults,
  setWebSearchStatus,
  startStream,
  upsertMcpToolCall,
} from "../store/chatStreamSlice";
import { useAppDispatch, useAppStore } from "../store/hooks";
import {
  buildImageGenerationPrompt,
  buildPendingAssistantMessage,
  buildPromptWithContext,
  cleanSearchQueryText,
  createPendingImageState,
  createPendingWebSearchState,
  getStreamErrorMessage,
  isImageAttachment,
  isImageMessageOrThread,
  resolveActiveConnectorIds,
  resolveConversationDefaultDocumentId,
  resolveTurnModelId,
} from "./chatStreamHelpers";
import { isAbortError, useChatStreamMutation } from "./queries/chat";
import { queryKeys } from "./queries/keys";
import { useImageGenerateMutation } from "./queries/images";

const DELTA_FLUSH_INTERVAL_MS = 32;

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

  const getActiveConnectorIds = useCallback(() => {
    const { enabledConnectorIds, excludedConnectorIds } = store.getState().composer;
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

  const {
    mutateAsync: runChatMutation,
    isPending: isChatPending,
    error: chatError,
    reset: resetChatMutation,
  } = useChatStreamMutation();
  const {
    mutateAsync: runImageMutation,
    isPending: isImagePending,
    error: imageError,
    reset: resetImageMutation,
  } = useImageGenerateMutation();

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

  const streamIntoMessage = useCallback(
    async (params: {
      prompt: string;
      conversationId: string;
      assistantMessageId: string;
      fullPromptForLlm: string;
      modelId: string;
      webSearch?: boolean;
      searchQuery?: string;
      searchMode?: WebSearchMode;
      enabledConnectors?: readonly string[];
      activeArtifactId?: string;
      selectedVersion?: number;
      pdfMode?: boolean;
      agentMode?: ChatAgentMode;
      attachmentIds?: readonly string[];
      requestId?: string;
    }) => {
      const {
        prompt,
        conversationId,
        assistantMessageId,
        fullPromptForLlm,
        modelId,
        webSearch = false,
        searchQuery,
        searchMode = "fast",
        enabledConnectors,
        activeArtifactId,
        selectedVersion,
        pdfMode = false,
        agentMode = "auto",
        attachmentIds,
        requestId,
      } = params;

      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;
      const unregisterAbort = registerStoreAbortHandler(store, () => {
        controller.abort();
      });

      let pendingDelta = "";
      let firstTokenReceived = false;
      let settled = false;
      let accumulated = "";
      let errorMessage: string | null = null;
      let webSearchErrorMessage: string | null = null;
      const startedAt = performance.now();

      const flushPendingDelta = () => {
        if (!pendingDelta) return;
        const delta = pendingDelta;
        pendingDelta = "";
        accumulated += delta;
        dispatch(
          appendAssistantDelta({
            conversationId,
            messageId: assistantMessageId,
            delta,
          }),
        );
      };

      dispatch(
        startStream({
          prompt,
          modelId,
          conversationId,
          messageId: assistantMessageId,
          webSearch: webSearch ? createPendingWebSearchState(searchMode) : null,
        }),
      );

      let flushTimerId: number | null = null;
      let flushRafId: number | null = null;

      const stopFlushScheduler = () => {
        if (flushTimerId !== null) {
          window.clearTimeout(flushTimerId);
          flushTimerId = null;
        }
        if (flushRafId !== null) {
          window.cancelAnimationFrame(flushRafId);
          flushRafId = null;
        }
      };

      const scheduleDeltaFlush = () => {
        if (flushTimerId !== null || flushRafId !== null) return;
        flushTimerId = window.setTimeout(() => {
          flushTimerId = null;
          flushRafId = window.requestAnimationFrame(() => {
            flushRafId = null;
            if (!controller.signal.aborted && mountedRef.current) {
              flushPendingDelta();
            }
          });
        }, DELTA_FLUSH_INTERVAL_MS);
      };

      controller.signal.addEventListener("abort", stopFlushScheduler, {
        once: true,
      });

      try {
        await runChatMutation({
          conversationId,
          assistantMessageId,
          modelId,
          payload: {
            prompt: fullPromptForLlm,
            chatId: conversationId,
            requestId: requestId ?? createEntityId("req"),
            ...(activeArtifactId ? { activeArtifactId } : {}),
            ...(selectedVersion !== undefined ? { selectedVersion } : {}),
            ...(pdfMode ? { pdfMode: true } : {}),
            agentMode,
            ...(attachmentIds && attachmentIds.length > 0
              ? { attachmentIds: [...attachmentIds] }
              : {}),
            model: modelId,
            ...(webSearch
              ? {
                  webSearch: true,
                  searchQuery: searchQuery ?? prompt,
                  searchMode,
                }
              : {}),
            ...(enabledConnectors && enabledConnectors.length > 0
              ? { enabledConnectors: [...enabledConnectors] }
              : {}),
          },
          signal: controller.signal,
          onEvent: (event) => {
            if (controller.signal.aborted || !mountedRef.current) return;

            switch (event.event) {
              case "document_status": {
                dispatch(setDocumentStatus(event.data));
                dispatch(
                  setAssistantDocumentStatus({
                    conversationId,
                    messageId: assistantMessageId,
                    event: event.data,
                  }),
                );
                break;
              }
              case "document_artifact": {
                dispatch(
                  upsertAssistantDocumentArtifact({
                    conversationId,
                    messageId: assistantMessageId,
                    artifact: event.data,
                  }),
                );
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.documents.detail(event.data.documentId),
                });
                const ws = store.getState().pdfWorkspace;
                if (
                  ws.isPanelOpen &&
                  ws.activeDocumentId === event.data.documentId
                ) {
                  dispatch(setActivePdfVersion(event.data.version));
                }
                break;
              }
              case "mcp_tool_call": {
                dispatch(upsertMcpToolCall(event.data));
                dispatch(
                  upsertAssistantMcpToolCall({
                    conversationId,
                    messageId: assistantMessageId,
                    event: event.data,
                  }),
                );
                break;
              }
              case "search_status": {
                if (event.data.status === "error") {
                  webSearchErrorMessage =
                    event.data.error ?? "Web search failed.";
                }
                dispatch(setWebSearchStatus(event.data));
                dispatch(
                  setAssistantWebSearchStatus({
                    conversationId,
                    messageId: assistantMessageId,
                    ...event.data,
                  }),
                );
                break;
              }
              case "search_results": {
                dispatch(setWebSearchResults(event.data));
                dispatch(
                  setAssistantWebSearchResults({
                    conversationId,
                    messageId: assistantMessageId,
                    data: event.data,
                  }),
                );
                break;
              }
              case "model_delta": {
                const isFirst = !firstTokenReceived;
                if (isFirst) {
                  firstTokenReceived = true;
                  dispatch(
                    setModelFirstToken({
                      ttftMs: performance.now() - startedAt,
                    }),
                  );
                }
                pendingDelta += event.data.delta;
                if (isFirst) {
                  flushPendingDelta();
                } else {
                  scheduleDeltaFlush();
                }
                break;
              }
              case "model_done": {
                settled = true;
                flushPendingDelta();
                dispatch(
                  setModelDone({
                    ttftMs: event.data.ttftMs,
                    totalMs: event.data.totalMs,
                    usage: event.data.usage,
                  }),
                );
                break;
              }
              case "model_error":
                settled = true;
                flushPendingDelta();
                errorMessage = event.data.error;
                dispatch(setModelError({ error: event.data.error }));
                break;
              case "done":
                dispatch(finishStream());
                break;
            }
          },
        });
      } catch (error) {
        if (!isAbortError(error, controller.signal) && mountedRef.current) {
          const message = getStreamErrorMessage(error);
          flushPendingDelta();
          if (webSearch && !webSearchErrorMessage) {
            const currentSearchStatus =
              store.getState().chatStream.webSearch?.status;
            if (
              currentSearchStatus === "preparing" ||
              currentSearchStatus === "searching"
            ) {
              webSearchErrorMessage = message;
              dispatch(setWebSearchStatus({ status: "error", error: message }));
              dispatch(
                setAssistantWebSearchStatus({
                  conversationId,
                  messageId: assistantMessageId,
                  status: "error",
                  error: message,
                }),
              );
            }
          }
          errorMessage = message;
          if (!settled) {
            dispatch(setModelError({ error: message }));
          }
        }
      } finally {
        controller.signal.removeEventListener("abort", stopFlushScheduler);
        unregisterAbort();
        stopFlushScheduler();

        if (mountedRef.current && controllerRef.current === controller) {
          controllerRef.current = null;
          const preFinishState = store.getState();
          const streamMatchesTurn =
            preFinishState.chatStream.activeMessageId === assistantMessageId;

          if (!controller.signal.aborted) {
            flushPendingDelta();
          }
          dispatch(finishStream());

          if (streamMatchesTurn) {
            const fallbackContent = accumulated.trim()
              ? undefined
              : webSearchErrorMessage
                ? undefined
                : errorMessage
                  ? `**Request error:** ${errorMessage}`
                  : controller.signal.aborted
                    ? undefined
                    : "Stream stopped before a response completed.";

            dispatch(
              finalizeAssistantMessage({
                conversationId,
                messageId: assistantMessageId,
                finalContent: fallbackContent,
              }),
            );
          }
        }
      }
    },
    [dispatch, queryClient, runChatMutation, store],
  );

  const streamImageIntoMessage = useCallback(
    async (params: {
      prompt: string;
      apiPrompt?: string;
      steps?: number;
      conversationId: string;
      assistantMessageId: string;
    }) => {
      const {
        prompt,
        apiPrompt,
        steps = 4,
        conversationId,
        assistantMessageId,
      } = params;

      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;
      const unregisterAbort = registerStoreAbortHandler(store, () => {
        controller.abort();
      });

      dispatch(setComposerStreaming(true));
      let streamErrored = false;

      try {
        const summary = await runImageMutation({
          conversationId,
          assistantMessageId,
          payload: { prompt: apiPrompt ?? prompt, steps },
          signal: controller.signal,
          onEvent: (event) => {
            if (!controller.signal.aborted && mountedRef.current) {
              if (event.stage === "error") {
                streamErrored = true;
              } else if (event.stage === "complete") {
                dispatch(setUnlinkedEditConversationId(null));
              }
              dispatch(
                applyAssistantImageEvent({
                  conversationId,
                  messageId: assistantMessageId,
                  event,
                  updatedAt: Date.now(),
                }),
              );
            }
          },
        });

        if (summary.error) {
          streamErrored = true;
        }
      } catch (error) {
        if (!isAbortError(error, controller.signal) && mountedRef.current) {
          streamErrored = true;
          dispatch(
            setAssistantImageError({
              conversationId,
              messageId: assistantMessageId,
              message: getStreamErrorMessage(error),
              onlyIfPending: true,
            }),
          );
        }
      } finally {
        unregisterAbort();
        if (mountedRef.current && controllerRef.current === controller) {
          controllerRef.current = null;
          dispatch(setComposerStreaming(false));

          if (controller.signal.aborted) {
            dispatch(
              setAssistantImageError({
                conversationId,
                messageId: assistantMessageId,
                message: "Generation cancelled.",
                onlyIfPending: true,
              }),
            );
          } else if (streamErrored) {
            const latestState = store.getState();
            if (
              latestState.workspaceUi.activeConversationId === conversationId &&
              latestState.composer.draft.trim() === ""
            ) {
              dispatch(setDraft(prompt));
            }
          }
        }
      }
    },
    [dispatch, runImageMutation, store],
  );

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
          ? activeConversation.messages
              .slice(0, idx)
              .find((m) => m.generatedImage?.id === parentImageId)
              ?.generatedImage ?? null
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
