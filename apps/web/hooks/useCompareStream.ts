"use client";

import { useCallback, useEffect, useRef } from "react";
import { CLOUDFLARE_FLUX_MODEL_ID } from "@/lib/arena/constants";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import { deriveConversationTitle } from "@/lib/gemini/response-engine";
import { registerStoreAbortHandler } from "@/store";
import type { ResponseMode } from "@/store/arenaConfigSlice";
import { setResponseMode } from "@/store/arenaConfigSlice";
import {
  clearAttachments,
  setDraft,
  setIsStreaming as setComposerStreaming,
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
} from "@/store/conversationsSlice";
import { selectActiveConversation, selectActiveGem } from "@/store/selectors";
import {
  setActiveConversationId,
  setActiveView,
} from "@/store/workspaceUiSlice";
import type {
  GeminiComposerMode,
  GeminiConversation,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiModelId,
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
  startStream,
} from "../store/arenaStreamSlice";
import { useAppDispatch, useAppStore } from "../store/hooks";
import { isAbortError, useCompareMutation } from "./queries/compare";
import { useImageGenerateMutation } from "./queries/images";

const DELTA_FLUSH_INTERVAL_MS = 45;

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The compare request failed";
}

function createPendingImageState(
  id: string,
  originalPrompt: string,
): GeminiGeneratedImage {
  return {
    id,
    originalPrompt,
    refinedPrompt: null,
    stage: "refining",
    imageUrl: null,
    key: null,
    error: null,
  };
}

function resolveTurnTarget(params: {
  isImageTurn: boolean;
  responseMode: ResponseMode;
  singleModelId: string;
  arenaModels: readonly string[];
}): {
  isArenaTurn: boolean;
  modelsToRun: string[];
  singleModelId: string | undefined;
} {
  const { isImageTurn, responseMode, singleModelId, arenaModels } = params;
  const isArenaTurn = !isImageTurn && responseMode === "arena";
  const resolvedSingle = isImageTurn ? CLOUDFLARE_FLUX_MODEL_ID : singleModelId;
  return {
    isArenaTurn,
    modelsToRun: isArenaTurn ? [...arenaModels] : [resolvedSingle],
    singleModelId: isArenaTurn ? undefined : resolvedSingle,
  };
}

function buildPendingAssistantMessage(params: {
  id: string;
  prompt: string;
  createdAt: number;
  selectedModel: GeminiModelId;
  composerMode: GeminiComposerMode;
  toolId: GeminiToolId | null;
  isImageTurn: boolean;
  isArenaTurn: boolean;
  singleModelId: string | undefined;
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
    isArena: params.isArenaTurn,
    singleModelId: params.singleModelId,
    generatedImage: params.isImageTurn
      ? createPendingImageState(params.id, params.prompt)
      : undefined,
  };
}

export function useCompareStream() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const controllerRef = useRef<AbortController | null>(null);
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
    }) => {
      const {
        prompt,
        conversationId,
        assistantMessageId,
        fullPromptForLlm,
        mode,
        modelsToRun,
        judgeModelId,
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
                  updatedAt: Date.now(),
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
              updatedAt: Date.now(),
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
          },
          signal: controller.signal,
          onEvent: (event) => {
            if (controller.signal.aborted) return;

            switch (event.event) {
              case "model_delta": {
                const { modelId, delta } = event.data;
                if (!firstTokenModels.has(modelId)) {
                  firstTokenModels.add(modelId);
                  dispatch(
                    setModelFirstToken({
                      modelId,
                      ttftMs: performance.now() - startedAt,
                    }),
                  );
                }
                pendingDeltas[modelId] = (pendingDeltas[modelId] ?? "") + delta;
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
                if (mode === "single" && event.data.modelId === singleModelKey) {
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
          const message = getErrorMessage(error);
          flushPendingAll();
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
          flushPendingAll();
          controllerRef.current = null;
          dispatch(finishStream());

          if (mode === "arena") {
            const latestState = store.getState();
            const arenaState = latestState.arenaStream;
            const winnerId = arenaState.judge.verdict?.winnerModel;
            const winningContent =
              (winnerId ? arenaState.byModel[winnerId]?.text : undefined) ||
              modelsToRun
                .map((id) => arenaState.byModel[id]?.text)
                .find((text) => Boolean(text && text.trim())) ||
              "Stream stopped before a response completed.";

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
          } else {
            const fallbackContent = singleAccumulated.trim()
              ? undefined
              : singleErrorMessage
                ? `**Request error:** ${singleErrorMessage}`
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
    [dispatch, runCompareMutation, store],
  );

  const streamImageIntoMessage = useCallback(
    async (params: {
      prompt: string;
      conversationId: string;
      assistantMessageId: string;
    }) => {
      const { prompt, conversationId, assistantMessageId } = params;

      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;
      const unregisterAbort = registerStoreAbortHandler(store, () => {
        controller.abort();
      });

      dispatch(setComposerStreaming(true));

      try {
        const summary = await runImageMutation({
          conversationId,
          assistantMessageId,
          payload: { prompt, steps: 4 },
          signal: controller.signal,
          onEvent: (event) => {
            if (!controller.signal.aborted) {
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

        if (summary.aborted) {
          dispatch(
            setAssistantImageError({
              conversationId,
              messageId: assistantMessageId,
              message: "Generation cancelled.",
              onlyIfPending: true,
            }),
          );
        }
      } catch (error) {
        if (!isAbortError(error, controller.signal)) {
          dispatch(
            setAssistantImageError({
              conversationId,
              messageId: assistantMessageId,
              message: getErrorMessage(error),
              onlyIfPending: true,
            }),
          );
        }
      } finally {
        unregisterAbort();
        if (controller.signal.aborted) {
          dispatch(
            setAssistantImageError({
              conversationId,
              messageId: assistantMessageId,
              message: "Generation cancelled.",
              onlyIfPending: true,
            }),
          );
        }
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          dispatch(setComposerStreaming(false));
        }
      }
    },
    [dispatch, runImageMutation, store],
  );

  const sendPrompt = useCallback(
    async (overridePrompt?: string, overrideTool?: GeminiToolId | null) => {
      const state = store.getState();
      const { selectedModel, composerMode, activeTool, draft, attachments } =
        state.composer;
      const {
        responseMode,
        singleModelId,
        selectedModels: arenaModels,
        judgeModel: configuredJudge,
      } = state.arenaConfig;
      const { activeConversationId, isTemporaryMode, activeGemId } =
        state.workspaceUi;
      const activeGem = selectActiveGem(state);

      const promptText = (overridePrompt ?? draft).trim();
      const toolUsed = overrideTool !== undefined ? overrideTool : activeTool;
      const isImageTurn = toolUsed === "create-images";

      if (isImageTurn) {
        if (!promptText) return;
        if (responseMode !== "single") {
          dispatch(setResponseMode("single"));
        }
      } else if (!promptText && attachments.length === 0) {
        return;
      }

      const target = resolveTurnTarget({
        isImageTurn,
        responseMode,
        singleModelId,
        arenaModels,
      });
      const userContent =
        promptText || `Attached ${attachments.length} file(s)`;
      const now = Date.now();
      const userMessage: GeminiMessage = {
        id: createEntityId("msg"),
        role: "user",
        content: userContent,
        createdAt: now,
        modelId: selectedModel,
        composerMode,
        toolId: toolUsed,
        attachments:
          !isImageTurn && attachments.length > 0 ? [...attachments] : undefined,
      };

      const assistantMessage = buildPendingAssistantMessage({
        id: createEntityId("msg"),
        prompt: userContent,
        createdAt: now + 1,
        selectedModel,
        composerMode,
        toolId: toolUsed,
        isImageTurn,
        isArenaTurn: target.isArenaTurn,
        singleModelId: target.singleModelId,
      });

      let targetConversationId = activeConversationId;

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

      if (isImageTurn) {
        await streamImageIntoMessage({
          prompt: userContent,
          conversationId: targetConversationId,
          assistantMessageId: assistantMessage.id,
        });
        return;
      }

      const customInstructions =
        state.conversations.settings.customInstructions.trim();
      const fullPromptForLlm = [
        activeGem ? `[Persona: ${activeGem.name}] ${activeGem.instruction}` : "",
        customInstructions ? `[User instructions]: ${customInstructions}` : "",
        toolUsed ? `[Preferred tool focus: ${toolUsed}]` : "",
        userContent,
      ]
        .filter(Boolean)
        .join("\n\n");

      await streamIntoMessage({
        prompt: userContent,
        conversationId: targetConversationId,
        assistantMessageId: assistantMessage.id,
        fullPromptForLlm,
        mode: responseMode,
        modelsToRun: target.modelsToRun,
        judgeModelId: configuredJudge,
      });
    },
    [dispatch, store, streamImageIntoMessage, streamIntoMessage],
  );

  const editUserMessage = useCallback(
    async (messageId: string, newContent: string) => {
      const state = store.getState();
      const activeConversation = selectActiveConversation(state);
      if (!activeConversation) return;

      const msgIndex = activeConversation.messages.findIndex(
        (m) => m.id === messageId,
      );
      if (msgIndex === -1) return;

      const originalMsg = activeConversation.messages[msgIndex]!;
      const { selectedModel, composerMode, activeTool } = state.composer;
      const {
        responseMode,
        singleModelId,
        selectedModels: arenaModels,
        judgeModel: configuredJudge,
      } = state.arenaConfig;
      const effectiveTool = originalMsg.toolId ?? activeTool;
      const isImageTurn = effectiveTool === "create-images";
      const target = resolveTurnTarget({
        isImageTurn,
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
        isArenaTurn: target.isArenaTurn,
        singleModelId: target.singleModelId,
      });

      dispatch(
        replaceHistoryFromIndex({
          conversationId: activeConversation.id,
          truncateFromIndex: msgIndex,
          replacementMessages: [updatedUserMsg, assistantMsg],
          updatedAt: now,
        }),
      );

      if (isImageTurn) {
        await streamImageIntoMessage({
          prompt: newContent,
          conversationId: activeConversation.id,
          assistantMessageId: assistantMsg.id,
        });
        return;
      }

      await streamIntoMessage({
        prompt: newContent,
        conversationId: activeConversation.id,
        assistantMessageId: assistantMsg.id,
        fullPromptForLlm: newContent,
        mode: responseMode,
        modelsToRun: target.modelsToRun,
        judgeModelId: configuredJudge,
      });
    },
    [dispatch, store, streamImageIntoMessage, streamIntoMessage],
  );

  const regenerateAssistantMessage = useCallback(
    async (assistantMessageId: string) => {
      const state = store.getState();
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

      const {
        responseMode,
        singleModelId,
        selectedModels: arenaModels,
        judgeModel: configuredJudge,
      } = state.arenaConfig;
      const isImageTurn =
        Boolean(targetAssistantMsg?.generatedImage) ||
        targetAssistantMsg?.toolId === "create-images" ||
        userPromptMsg.toolId === "create-images";
      const target = resolveTurnTarget({
        isImageTurn,
        responseMode,
        singleModelId,
        arenaModels,
      });

      dispatch(
        resetAssistantMessageForRegenerate({
          conversationId: activeConversation.id,
          messageId: assistantMessageId,
          isArena: target.isArenaTurn,
          singleModelId: target.singleModelId,
          generatedImage: isImageTurn
            ? createPendingImageState(assistantMessageId, userPromptMsg.content)
            : undefined,
        }),
      );

      if (isImageTurn) {
        await streamImageIntoMessage({
          prompt: userPromptMsg.content,
          conversationId: activeConversation.id,
          assistantMessageId,
        });
        return;
      }

      await streamIntoMessage({
        prompt: userPromptMsg.content,
        conversationId: activeConversation.id,
        assistantMessageId,
        fullPromptForLlm: userPromptMsg.content,
        mode: responseMode,
        modelsToRun: target.modelsToRun,
        judgeModelId: configuredJudge,
      });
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
