"use client";

import { useCallback, useEffect, useRef } from "react";
import type {
  CompareEvent,
  JudgeRanking,
  JudgeVerdict,
  ModelUsage,
} from "@satyaki/types";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import { deriveConversationTitle } from "@/lib/gemini/response-engine";
import { clearAttachments, setDraft } from "@/store/composerSlice";
import type { ResponseMode } from "@/store/arenaConfigSlice";
import {
  appendAssistantDelta,
  appendConversationTurn,
  finalizeAssistantMessage,
  prependConversation,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
  saveArenaTurnSnapshot,
} from "@/store/conversationsSlice";
import { selectActiveConversation, selectActiveGem } from "@/store/selectors";
import { registerStoreAbortHandler } from "@/store";
import {
  setActiveConversationId,
  setActiveView,
} from "@/store/workspaceUiSlice";
import type {
  GeminiConversation,
  GeminiMessage,
  GeminiToolId,
} from "@/types/gemini";
import { api } from "../lib/api";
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

const DELTA_FLUSH_INTERVAL_MS = 45;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseEventData(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    throw new TypeError("Compare stream event data was not valid JSON");
  }
}

function parseUsage(value: unknown): ModelUsage {
  if (!isRecord(value)) {
    return { inputTokens: 0, outputTokens: 0 };
  }
  return {
    inputTokens: typeof value.inputTokens === "number" ? value.inputTokens : 0,
    outputTokens:
      typeof value.outputTokens === "number" ? value.outputTokens : 0,
  };
}

function parseRankings(value: unknown): JudgeRanking[] {
  if (!Array.isArray(value)) {
    throw new TypeError("Judge rankings must be an array");
  }
  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.modelId !== "string" ||
      typeof item.rank !== "number" ||
      typeof item.accuracyScore !== "number" ||
      typeof item.clarityScore !== "number" ||
      typeof item.rationale !== "string"
    ) {
      throw new TypeError("Judge ranking item is malformed");
    }
    return {
      modelId: item.modelId,
      rank: item.rank,
      accuracyScore: item.accuracyScore,
      clarityScore: item.clarityScore,
      rationale: item.rationale,
    };
  });
}

function parseCompareEvent(value: unknown): CompareEvent {
  if (!isRecord(value) || typeof value.event !== "string") {
    throw new TypeError("Compare stream returned an invalid event");
  }

  const data = parseEventData(value.data);

  if (value.event === "done") {
    return { event: "done", data: {} };
  }

  if (!isRecord(data)) {
    throw new TypeError(
      `Compare stream event "${value.event}" has invalid data`,
    );
  }

  if (
    value.event === "model_delta" &&
    typeof data.modelId === "string" &&
    typeof data.delta === "string"
  ) {
    return {
      event: "model_delta",
      data: { modelId: data.modelId, delta: data.delta },
    };
  }

  if (
    value.event === "model_done" &&
    typeof data.modelId === "string" &&
    typeof data.totalMs === "number"
  ) {
    return {
      event: "model_done",
      data: {
        modelId: data.modelId,
        ttftMs: typeof data.ttftMs === "number" ? data.ttftMs : data.totalMs,
        totalMs: data.totalMs,
        usage: parseUsage(data.usage),
      },
    };
  }

  if (
    value.event === "model_error" &&
    typeof data.modelId === "string" &&
    typeof data.error === "string"
  ) {
    return {
      event: "model_error",
      data: { modelId: data.modelId, error: data.error },
    };
  }

  if (value.event === "judge_start" && typeof data.judgeModel === "string") {
    return { event: "judge_start", data: { judgeModel: data.judgeModel } };
  }

  if (
    value.event === "judge_result" &&
    typeof data.judgeModel === "string" &&
    typeof data.winnerModel === "string" &&
    typeof data.summary === "string"
  ) {
    const verdict: JudgeVerdict = {
      judgeModel: data.judgeModel,
      winnerModel: data.winnerModel,
      summary: data.summary,
      rankings: parseRankings(data.rankings),
    };
    return { event: "judge_result", data: verdict };
  }

  if (value.event === "judge_error" && typeof data.error === "string") {
    return { event: "judge_error", data: { error: data.error } };
  }

  throw new TypeError(
    `Unsupported or malformed compare event "${value.event}"`,
  );
}

function isAbortError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return error instanceof DOMException && error.name === "AbortError";
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The compare request failed";
}

export function useCompareStream() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const controllerRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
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
        const response = await api.api.compare.post(
          {
            prompt: fullPromptForLlm,
            models: [...modelsToRun],
            judgeModel: mode === "arena" ? judgeModelId : undefined,
          },
          { fetch: { signal: controller.signal } },
        );

        if (response.error) {
          throw new Error(`Compare request failed (${response.status})`);
        }

        for await (const rawEvent of response.data) {
          if (controller.signal.aborted) break;

          const event = parseCompareEvent(rawEvent);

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
        }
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
    [dispatch, store],
  );

  const sendPrompt = useCallback(
    async (overridePrompt?: string, overrideTool?: GeminiToolId | null) => {
      const state = store.getState();
      const { selectedModel, composerMode, activeTool, draft, attachments } =
        state.composer;
      const { responseMode, singleModelId, selectedModels: arenaModels, judgeModel: configuredJudge } =
        state.arenaConfig;
      const { activeConversationId, isTemporaryMode, activeGemId } =
        state.workspaceUi;
      const activeGem = selectActiveGem(state);

      const promptText = (overridePrompt ?? draft).trim();
      const toolUsed = overrideTool !== undefined ? overrideTool : activeTool;

      if (!promptText && attachments.length === 0) return;

      const isArenaTurn = responseMode === "arena";
      const modelsToRun = isArenaTurn ? [...arenaModels] : [singleModelId];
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
        attachments: attachments.length > 0 ? [...attachments] : undefined,
      };

      const assistantMessage: GeminiMessage = {
        id: createEntityId("msg"),
        role: "assistant",
        content: "",
        createdAt: now + 1,
        modelId: selectedModel,
        composerMode,
        toolId: toolUsed,
        isStreaming: true,
        isArena: isArenaTurn,
        singleModelId: isArenaTurn ? undefined : singleModelId,
      };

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
        modelsToRun,
        judgeModelId: configuredJudge,
      });
    },
    [dispatch, store, streamIntoMessage],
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
      const { responseMode, singleModelId, selectedModels: arenaModels, judgeModel: configuredJudge } =
        state.arenaConfig;
      const isArenaTurn = responseMode === "arena";
      const modelsToRun = isArenaTurn ? [...arenaModels] : [singleModelId];
      const now = Date.now();
      const updatedUserMsg: GeminiMessage = {
        ...originalMsg,
        content: newContent,
        createdAt: now,
      };
      const assistantMsg: GeminiMessage = {
        id: createEntityId("msg"),
        role: "assistant",
        content: "",
        createdAt: now + 1,
        modelId: selectedModel,
        composerMode,
        toolId: originalMsg.toolId ?? activeTool,
        isStreaming: true,
        isArena: isArenaTurn,
        singleModelId: isArenaTurn ? undefined : singleModelId,
      };

      dispatch(
        replaceHistoryFromIndex({
          conversationId: activeConversation.id,
          truncateFromIndex: msgIndex,
          replacementMessages: [updatedUserMsg, assistantMsg],
          updatedAt: now,
        }),
      );

      await streamIntoMessage({
        prompt: newContent,
        conversationId: activeConversation.id,
        assistantMessageId: assistantMsg.id,
        fullPromptForLlm: newContent,
        mode: responseMode,
        modelsToRun,
        judgeModelId: configuredJudge,
      });
    },
    [dispatch, store, streamIntoMessage],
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

      const userPromptMsg = [...activeConversation.messages.slice(0, idx)]
        .reverse()
        .find((m) => m.role === "user");
      if (!userPromptMsg) return;

      const { responseMode, singleModelId, selectedModels: arenaModels, judgeModel: configuredJudge } =
        state.arenaConfig;
      const isArenaTurn = responseMode === "arena";
      const modelsToRun = isArenaTurn ? [...arenaModels] : [singleModelId];

      dispatch(
        resetAssistantMessageForRegenerate({
          conversationId: activeConversation.id,
          messageId: assistantMessageId,
          isArena: isArenaTurn,
          singleModelId: isArenaTurn ? undefined : singleModelId,
        }),
      );

      await streamIntoMessage({
        prompt: userPromptMsg.content,
        conversationId: activeConversation.id,
        assistantMessageId,
        fullPromptForLlm: userPromptMsg.content,
        mode: responseMode,
        modelsToRun,
        judgeModelId: configuredJudge,
      });
    },
    [dispatch, store, streamIntoMessage],
  );

  return {
    sendPrompt,
    stop,
    editUserMessage,
    regenerateAssistantMessage,
  };
}
