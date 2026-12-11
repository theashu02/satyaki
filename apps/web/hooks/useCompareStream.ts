"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import { deriveConversationTitle } from "@/lib/gemini/textTransform";
import { registerStoreAbortHandler } from "@/store";
import type { ResponseMode } from "@/store/arenaConfigSlice";
import { setResponseMode } from "@/store/arenaConfigSlice";
import {
  addAttachments,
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
} from "@/store/conversationsSlice";
import {
  selectActiveConversation,
  selectActiveEditTargetImage,
  selectActiveGem,
  selectIsAnyStreaming,
} from "@/store/selectors";
import { revokeMessageAttachmentsThunk } from "@/store/workspaceThunks";
import {
  setActiveConversationId,
  setActiveView,
} from "@/store/workspaceUiSlice";
import type {
  WebSearchMode,
} from "@satyaki/types";
import type {
  GeminiConversation,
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
  resolveTurnTarget,
  selectArenaWinningContent,
} from "./compareStreamHelpers";
import { isAbortError, useCompareMutation } from "./queries/compare";
import { useImageGenerateMutation } from "./queries/images";

const DELTA_FLUSH_INTERVAL_MS = 20;

export function useCompareStream() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const controllerRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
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
    return () => {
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

      const flushPendingAll = () => {
        const batch = { ...pendingDeltas };
        for (const modelId of Object.keys(pendingDeltas)) {
          delete pendingDeltas[modelId];
        }
        if (Object.keys(batch).length > 0) {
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
        }
      };

      const flushSingleModel = (modelId: string) => {
        const delta = pendingDeltas[modelId];
        if (!delta) return;
        delete pendingDeltas[modelId];
        dispatch(flushDeltas({ [modelId]: delta }));
        if (mode === "single" && modelId === singleModelKey) {
          singleAccumulated += delta;
          dispatch(
            appendAssistantDelta({
              conversationId,
              messageId: assistantMessageId,
              delta,
            }),
          );
        }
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

      const flushTimer = window.setInterval(
        flushPendingAll,
        DELTA_FLUSH_INTERVAL_MS,
      );

      try {
        await runCompareMutation({
          conversationId,
          assistantMessageId,
          mode,
          payload: {
            prompt: fullPromptForLlm,
            models: [...modelsToRun],
            judgeModel: mode === "arena" ? judgeModelId : undefined,
            ...(webSearch
              ? {
                  webSearch: true,
                  searchQuery: searchQuery ?? prompt,
                  searchMode,
                }
              : {}),
          },
          signal: controller.signal,
          onEvent: (event) => {
            if (controller.signal.aborted) return;

            switch (event.event) {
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
        if (!isAbortError(error, controller.signal)) {
          const message = getStreamErrorMessage(error);
          flushPendingAll();
          if (webSearch && !webSearchErrorMessage) {
            const currentSearchStatus = store.getState().arenaStream.webSearch?.status;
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
        unregisterAbort();
        window.clearInterval(flushTimer);

        if (controllerRef.current === controller) {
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
      const { prompt, apiPrompt, steps = 4, conversationId, assistantMessageId } =
        params;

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
            if (!controller.signal.aborted) {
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
        if (!isAbortError(error, controller.signal)) {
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
        if (controllerRef.current === controller) {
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
      const isWebSearchTurn = !isImageTurn && toolUsed === "web-search";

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
        const target = resolveTurnTarget({
          isImageTurn,
          isWebSearchTurn,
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
          targetConversationId = createEntityId("conv");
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

        dispatch(setActiveView("chat"));
        if (overridePrompt === undefined) {
          dispatch(setDraft(""));
        }
        dispatch(clearAttachments());

        if (createdNewConversation && !isTemporaryMode) {
          router.push(`/app/${encodeURIComponent(targetConversationId)}`);
        }

        if (isImageTurn) {
          const apiPrompt = buildImageGenerationPrompt({
            prompt: userContent,
            attachments,
            previousImage: isFollowUpEdit ? editTargetImage : null,
          });
          await streamImageIntoMessage({
            prompt: userContent,
            apiPrompt,
            steps: imageSteps,
            conversationId: targetConversationId,
            assistantMessageId: assistantMessage.id,
          });
          return;
        }

        const fullPromptForLlm = buildPromptWithContext({
          userContent,
          activeGem,
          customInstructions: state.conversations.settings.customInstructions,
          toolUsed,
        });

        await streamIntoMessage({
          prompt: userContent,
          conversationId: targetConversationId,
          assistantMessageId: assistantMessage.id,
          fullPromptForLlm,
          mode: target.isArenaTurn ? "arena" : "single",
          modelsToRun: target.modelsToRun,
          judgeModelId: configuredJudge,
          webSearch: isWebSearchTurn,
          searchQuery: isWebSearchTurn
            ? cleanSearchQueryText(userContent) || userContent
            : undefined,
          searchMode: isWebSearchTurn ? webSearchMode : undefined,
        });
      } finally {
        submittingRef.current = false;
      }
    },
    [dispatch, router, store, streamImageIntoMessage, streamIntoMessage],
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
        const {
          responseMode,
          singleModelId,
          selectedModels: arenaModels,
          judgeModel: configuredJudge,
        } = state.arenaConfig;
        const effectiveTool = originalMsg.toolId ?? activeTool;
        const isImageTurn = effectiveTool === "create-images";
        const isWebSearchTurn = !isImageTurn && effectiveTool === "web-search";
        const target = resolveTurnTarget({
          isImageTurn,
          isWebSearchTurn,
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

        if (isImageTurn) {
          const apiPrompt = buildImageGenerationPrompt({
            prompt: newContent,
            attachments: originalMsg.attachments,
          });
          await streamImageIntoMessage({
            prompt: newContent,
            apiPrompt,
            steps: imageSteps,
            conversationId: activeConversation.id,
            assistantMessageId: assistantMsg.id,
          });
          return;
        }

        await streamIntoMessage({
          prompt: newContent,
          conversationId: activeConversation.id,
          assistantMessageId: assistantMsg.id,
          fullPromptForLlm: isWebSearchTurn
            ? cleanSearchQueryText(newContent) || newContent
            : newContent,
          mode: target.isArenaTurn ? "arena" : "single",
          modelsToRun: target.modelsToRun,
          judgeModelId: configuredJudge,
          webSearch: isWebSearchTurn,
          searchQuery: isWebSearchTurn
            ? cleanSearchQueryText(newContent) || newContent
            : undefined,
          searchMode: isWebSearchTurn ? webSearchMode : undefined,
        });
      } finally {
        submittingRef.current = false;
      }
    },
    [dispatch, store, streamImageIntoMessage, streamIntoMessage],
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
        const isImageTurn =
          isImageMessageOrThread(targetAssistantMsg) ||
          isImageMessageOrThread(userPromptMsg);
        const isWebSearchTurn =
          !isImageTurn &&
          (targetAssistantMsg?.toolId === "web-search" ||
            userPromptMsg.toolId === "web-search" ||
            Boolean(targetAssistantMsg?.webSearch));
        const resolvedSearchMode =
          targetAssistantMsg?.webSearch?.mode ?? state.composer.webSearchMode;
        const target = resolveTurnTarget({
          isImageTurn,
          isWebSearchTurn,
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

        if (isImageTurn) {
          const apiPrompt = buildImageGenerationPrompt({
            prompt: userPromptMsg.content,
            attachments: userPromptMsg.attachments,
            previousImage: previousCompletedImage,
          });
          await streamImageIntoMessage({
            prompt: userPromptMsg.content,
            apiPrompt,
            steps: state.composer.imageSteps,
            conversationId: activeConversation.id,
            assistantMessageId,
          });
          return;
        }

        await streamIntoMessage({
          prompt: userPromptMsg.content,
          conversationId: activeConversation.id,
          assistantMessageId,
          fullPromptForLlm: isWebSearchTurn
            ? cleanSearchQueryText(userPromptMsg.content) || userPromptMsg.content
            : userPromptMsg.content,
          mode: target.isArenaTurn ? "arena" : "single",
          modelsToRun: target.modelsToRun,
          judgeModelId: configuredJudge,
          webSearch: isWebSearchTurn,
          searchQuery: isWebSearchTurn
            ? cleanSearchQueryText(userPromptMsg.content) || userPromptMsg.content
            : undefined,
          searchMode: isWebSearchTurn ? resolvedSearchMode : undefined,
        });
      } finally {
        submittingRef.current = false;
      }
    },
    [dispatch, store, streamImageIntoMessage, streamIntoMessage],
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
