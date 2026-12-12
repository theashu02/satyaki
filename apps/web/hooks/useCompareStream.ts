"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import { deriveConversationTitle } from "@/lib/gemini/textTransform";
import { getConversationPath } from "@/lib/routes";
import { registerStoreAbortHandler } from "@/store";
import type { ResponseMode } from "@/store/arenaConfigSlice";
import { setResponseMode } from "@/store/arenaConfigSlice";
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
  saveArenaTurnSnapshot,
  setAssistantImageError,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  upsertAssistantMcpToolCall,
  upsertAssistantPdfJob,
} from "@/store/conversationsSlice";
import {
  selectActiveConversation,
  selectActiveEditTargetImage,
  selectActiveGem,
  selectIsAnyStreaming,
} from "@/store/selectors";
import { revokeMessageAttachmentsThunk } from "@/store/workspaceThunks";
import { setActiveConversationId } from "@/store/workspaceUiSlice";
import type { McpConnectionPublic, WebSearchMode } from "@satyaki/types";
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
  flushDeltas,
  setJudgeError,
  setJudgeEvaluating,
  setJudgeVerdict,
  setModelDone,
  setModelError,
  setModelFirstToken,
  setWebSearchResults,
  setWebSearchStatus,
  startStream,
  upsertMcpToolCall,
} from "../store/arenaStreamSlice";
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
  resolveConversationDefaultPdfArtifactId,
  resolveTurnTarget,
  selectArenaWinningContent,
  type TurnTarget,
} from "./compareStreamHelpers";
import { isAbortError, useCompareMutation } from "./queries/compare";
import { queryKeys } from "./queries/keys";
import { useImageGenerateMutation } from "./queries/images";

const DELTA_FLUSH_INTERVAL_MS = 32;

interface TurnDispatchInput {
  prompt: string;
  conversationId: string;
  assistantMessageId: string;
  isImageTurn: boolean;
  isWebSearchTurn: boolean;
  target: TurnTarget;
  judgeModelId: string;
  imageSteps: number;
  webSearchMode: WebSearchMode;
  attachments?: readonly GeminiAttachment[];
  previousImage?: GeminiGeneratedImage | null;
  activeGem: GeminiGem | null | undefined;
  customInstructions: string;
  toolUsed: GeminiToolId | null;
  enabledConnectors?: readonly string[];
}

export function useCompareStream() {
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
    mutateAsync: runCompareMutation,
    isPending: isComparePending,
    error: compareError,
    reset: resetCompareMutation,
  } = useCompareMutation();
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
      mode: ResponseMode;
      modelsToRun: readonly string[];
      judgeModelId: string;
      webSearch?: boolean;
      searchQuery?: string;
      searchMode?: WebSearchMode;
      enabledConnectors?: readonly string[];
      activeArtifactId?: string;
      selectedVersion?: number;
      pdfMode?: boolean;
      requestId?: string;
    }) => {
      const {
        prompt,
        conversationId,
        assistantMessageId,
        fullPromptForLlm,
        mode,
        modelsToRun,
        judgeModelId,
        webSearch = false,
        searchQuery,
        searchMode = "fast",
        enabledConnectors,
        activeArtifactId,
        selectedVersion,
        pdfMode = false,
        requestId,
      } = params;

      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;
      const unregisterAbort = registerStoreAbortHandler(store, () => {
        controller.abort();
      });

      const pendingDeltas: Record<string, string> = {};
      const settledModels = new Set<string>();
      const firstTokenModels = new Set<string>();
      const singleModelKey = modelsToRun[0] ?? "";
      let singleAccumulated = "";
      let singleErrorMessage: string | null = null;
      let webSearchErrorMessage: string | null = null;
      const startedAt = performance.now();

      const dispatchDeltaBatch = (batch: Record<string, string>) => {
        if (Object.keys(batch).length === 0) return;
        dispatch(flushDeltas(batch));
        if (mode === "single") {
          const singleDelta = batch[singleModelKey];
          if (singleDelta) {
            singleAccumulated += singleDelta;
            dispatch(
              appendAssistantDelta({
                conversationId,
                messageId: assistantMessageId,
                delta: singleDelta,
              }),
            );
          }
        }
      };

      const flushPendingAll = () => {
        const batch = { ...pendingDeltas };
        for (const modelId of Object.keys(pendingDeltas)) {
          delete pendingDeltas[modelId];
        }
        dispatchDeltaBatch(batch);
      };

      const flushSingleModel = (modelId: string) => {
        const delta = pendingDeltas[modelId];
        if (!delta) return;
        delete pendingDeltas[modelId];
        dispatchDeltaBatch({ [modelId]: delta });
      };

      dispatch(
        startStream({
          prompt,
          models: modelsToRun,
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
              flushPendingAll();
            }
          });
        }, DELTA_FLUSH_INTERVAL_MS);
      };

      controller.signal.addEventListener("abort", stopFlushScheduler, {
        once: true,
      });

      try {
        await runCompareMutation({
          conversationId,
          assistantMessageId,
          mode,
          payload: {
            prompt: fullPromptForLlm,
            chatId: conversationId,
            requestId: requestId ?? createEntityId("req"),
            ...(activeArtifactId ? { activeArtifactId } : {}),
            ...(selectedVersion !== undefined ? { selectedVersion } : {}),
            ...(pdfMode ? { pdfMode: true } : {}),
            models: [...modelsToRun],
            judgeModel: mode === "arena" ? judgeModelId : undefined,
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
              case "pdf_stage": {
                dispatch(
                  upsertAssistantPdfJob({
                    conversationId,
                    messageId: assistantMessageId,
                    event: event.data,
                  }),
                );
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
                const { modelId, delta } = event.data;
                const isFirstToken = !firstTokenModels.has(modelId);
                if (isFirstToken) {
                  firstTokenModels.add(modelId);
                  dispatch(
                    setModelFirstToken({
                      modelId,
                      ttftMs: performance.now() - startedAt,
                    }),
                  );
                }
                pendingDeltas[modelId] = (pendingDeltas[modelId] ?? "") + delta;
                if (isFirstToken) {
                  flushSingleModel(modelId);
                } else {
                  scheduleDeltaFlush();
                }
                break;
              }
              case "model_done": {
                const { modelId, ttftMs, totalMs, usage } = event.data;
                settledModels.add(modelId);
                flushSingleModel(modelId);
                dispatch(setModelDone({ modelId, ttftMs, totalMs, usage }));
                break;
              }
              case "model_error":
                settledModels.add(event.data.modelId);
                flushSingleModel(event.data.modelId);
                if (
                  mode === "single" &&
                  event.data.modelId === singleModelKey
                ) {
                  singleErrorMessage = event.data.error;
                }
                dispatch(setModelError(event.data));
                break;
              case "judge_start":
                dispatch(setJudgeEvaluating());
                break;
              case "judge_result":
                dispatch(setJudgeVerdict(event.data));
                break;
              case "judge_error":
                dispatch(setJudgeError(event.data.error));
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
          flushPendingAll();
          if (webSearch && !webSearchErrorMessage) {
            const currentSearchStatus =
              store.getState().arenaStream.webSearch?.status;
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
          if (mode === "single") {
            singleErrorMessage = message;
          } else {
            dispatch(setJudgeError(message));
          }
          for (const modelId of modelsToRun) {
            if (!settledModels.has(modelId)) {
              dispatch(setModelError({ modelId, error: message }));
            }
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
            preFinishState.arenaStream.activeMessageId === assistantMessageId;

          if (!controller.signal.aborted) {
            flushPendingAll();
          }
          dispatch(finishStream());

          if (streamMatchesTurn) {
            if (mode === "arena") {
              const latestState = store.getState();
              const arenaState = latestState.arenaStream;
              const hasAnyArenaOutput = Object.values(arenaState.byModel).some(
                (entry) => entry.text.length > 0,
              );

              if (!controller.signal.aborted || hasAnyArenaOutput) {
                const winningContent = webSearchErrorMessage
                  ? ""
                  : selectArenaWinningContent(modelsToRun, arenaState);

                const arenaModels: [string, string, string] = [
                  modelsToRun[0] ?? "",
                  modelsToRun[1] ?? "",
                  modelsToRun[2] ?? "",
                ];

                dispatch(
                  saveArenaTurnSnapshot({
                    conversationId,
                    messageId: assistantMessageId,
                    snapshot: {
                      models: arenaModels,
                      judgeModel: judgeModelId,
                      blindMode: latestState.arenaConfig.blindMode,
                      byModel: arenaState.byModel,
                      judge: arenaState.judge,
                    },
                    winningContent,
                  }),
                );
              }
              dispatch(
                finalizeAssistantMessage({
                  conversationId,
                  messageId: assistantMessageId,
                }),
              );
            } else {
              const fallbackContent = singleAccumulated.trim()
                ? undefined
                : webSearchErrorMessage
                  ? undefined
                  : singleErrorMessage
                    ? `**Request error:** ${singleErrorMessage}`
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
      }
    },
    [dispatch, runCompareMutation, store],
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
      const latestUi = latestState.workspaceUi;
      const attachedPdfArtifactId = input.attachments?.find(
        (att) => att.pdfArtifactId,
      )?.pdfArtifactId;
      const viewerArtifactId =
        latestUi.pdfViewer.chatId === input.conversationId
          ? (latestUi.pdfViewer.artifactId ?? undefined)
          : undefined;
      const historyArtifactId = resolveConversationDefaultPdfArtifactId(
        selectActiveConversation(latestState),
      );
      const activeArtifactId =
        attachedPdfArtifactId ?? viewerArtifactId ?? historyArtifactId;
      const selectedVersion =
        !attachedPdfArtifactId &&
        viewerArtifactId &&
        latestUi.pdfViewer.selectedVersion !== null
          ? latestUi.pdfViewer.selectedVersion
          : undefined;

      const isPdfTurn =
        input.toolUsed === "pdf" || Boolean(activeArtifactId);

      await streamIntoMessage({
        prompt: input.prompt,
        conversationId: input.conversationId,
        assistantMessageId: input.assistantMessageId,
        fullPromptForLlm,
        mode:
          isPdfTurn || input.target.isArenaTurn === false
            ? "single"
            : "arena",
        modelsToRun: isPdfTurn
          ? [input.target.modelsToRun[0]!]
          : input.target.modelsToRun,
        judgeModelId: input.judgeModelId,
        webSearch: input.isWebSearchTurn,
        searchQuery: input.isWebSearchTurn
          ? cleanSearchQueryText(input.prompt) || input.prompt
          : undefined,
        searchMode: input.isWebSearchTurn ? input.webSearchMode : undefined,
        enabledConnectors: input.enabledConnectors,
        activeArtifactId,
        selectedVersion,
        pdfMode: isPdfTurn,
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
        responseMode,
        singleModelId,
        selectedModels: arenaModels,
        judgeModel: configuredJudge,
      } = state.arenaConfig;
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
        if (responseMode !== "single") {
          dispatch(setResponseMode("single"));
        }
      } else if (!promptText && attachments.length === 0) {
        return;
      }

      submittingRef.current = true;
      try {
        const existingPdfInChat = resolveConversationDefaultPdfArtifactId(
          selectActiveConversation(state),
        );
        const hasAttachedPdf = attachments.some(
          (att) =>
            att.mimeType === "application/pdf" || Boolean(att.pdfArtifactId),
        );
        const target = resolveTurnTarget({
          isImageTurn,
          isWebSearchTurn,
          isPdfTurn: toolUsed === "pdf" || attachments.some((att) => att.mimeType === "application/pdf" || Boolean(att.pdfArtifactId)),
          hasActiveTool: toolUsed !== null,
          hasActiveConnectors: enabledConnectorIds.length > 0,
          responseMode,
          singleModelId,
          arenaModels,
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
          isArenaTurn: target.isArenaTurn,
          singleModelId: target.singleModelId,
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
          target,
          judgeModelId: configuredJudge,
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
          composerMode,
          activeTool,
          imageAspectRatio,
          imageSteps,
          webSearchMode,
        } = state.composer;
        const enabledConnectorIds = getActiveConnectorIds();
        const {
          responseMode,
          singleModelId,
          selectedModels: arenaModels,
          judgeModel: configuredJudge,
        } = state.arenaConfig;
        const activeGem = selectActiveGem(state);
        const effectiveTool = originalMsg.toolId ?? activeTool;
        const isImageTurn = effectiveTool === "create-images";
        const isWebSearchTurn = !isImageTurn && effectiveTool === "web-search";
        const target = resolveTurnTarget({
          isImageTurn,
          isWebSearchTurn,
          isPdfTurn: effectiveTool === "pdf",
          hasActiveTool: effectiveTool !== null,
          hasActiveConnectors: enabledConnectorIds.length > 0,
          responseMode,
          singleModelId,
          arenaModels,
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
          isArenaTurn: target.isArenaTurn,
          singleModelId: target.singleModelId,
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
          target,
          judgeModelId: configuredJudge,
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
        const {
          responseMode,
          singleModelId,
          selectedModels: arenaModels,
          judgeModel: configuredJudge,
        } = state.arenaConfig;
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
        const target = resolveTurnTarget({
          isImageTurn,
          isWebSearchTurn,
          isPdfTurn: effectiveTool === "pdf",
          hasActiveTool: effectiveTool !== null,
          hasActiveConnectors: enabledConnectorIds.length > 0,
          responseMode,
          singleModelId,
          arenaModels,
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
            isArena: target.isArenaTurn,
            singleModelId: target.singleModelId,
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
          target,
          judgeModelId: configuredJudge,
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
    resetCompareMutation();
    resetImageMutation();
  }, [resetCompareMutation, resetImageMutation]);

  return {
    sendPrompt,
    stop,
    editUserMessage,
    regenerateAssistantMessage,
    isPending: isComparePending || isImagePending,
    error: compareError ?? imageError,
    reset,
  };
}
