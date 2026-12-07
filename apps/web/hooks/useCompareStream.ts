"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  CompareEvent,
  JudgeRanking,
  JudgeVerdict,
  ModelUsage,
} from "@satyaki/types";
import { api } from "../lib/api";
import { queryKeys } from "./queries/keys";
import {
  flushDeltas,
  resetStream,
  setJudgeError,
  setJudgeEvaluating,
  setJudgeVerdict,
  setModelDone,
  setModelError,
  setModelFirstToken,
  startStream,
} from "../store/arenaStreamSlice";
import { useAppDispatch, useAppSelector } from "../store/hooks";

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

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The compare request failed";
}

export function useCompareStream(conversationId?: string) {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const selectedModels = useAppSelector(
    (state) => state.arenaConfig.selectedModels,
  );
  const judgeModel = useAppSelector((state) => state.arenaConfig.judgeModel);
  const controllerRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  useEffect(() => stop, [stop]);

  const sendPrompt = useCallback(
    async (prompt: string) => {
      if (controllerRef.current) {
        controllerRef.current.abort();
      }

      const controller = new AbortController();
      controllerRef.current = controller;
      const pendingDeltas: Record<string, string> = {};
      const startedAt = performance.now();
      const firstTokenModels = new Set<string>();
      let receivedJudgeVerdict = false;

      const flushPending = () => {
        const batch = { ...pendingDeltas };
        for (const modelId of Object.keys(pendingDeltas)) {
          delete pendingDeltas[modelId];
        }

        if (Object.keys(batch).length > 0) {
          dispatch(flushDeltas(batch));
        }
      };

      dispatch(startStream({ prompt, modelIds: selectedModels }));
      const flushTimer = window.setInterval(flushPending, 45);

      try {
        const response = await api.api.compare.post(
          {
            prompt,
            models: selectedModels,
            judgeModel,
          },
          { fetch: { signal: controller.signal } },
        );

        if (response.error) {
          throw new Error(`Compare request failed (${response.status})`);
        }

        for await (const rawEvent of response.data) {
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
            case "model_done":
              dispatch(
                setModelDone({
                  modelId: event.data.modelId,
                  totalMs: event.data.totalMs,
                }),
              );
              break;
            case "model_error":
              dispatch(setModelError(event.data));
              break;
            case "judge_start":
              dispatch(setJudgeEvaluating());
              break;
            case "judge_result":
              receivedJudgeVerdict = true;
              dispatch(setJudgeVerdict(event.data));
              break;
            case "judge_error":
              dispatch(setJudgeError());
              break;
            case "done":
              break;
          }
        }

        if (!receivedJudgeVerdict) {
          dispatch(setJudgeError());
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = getErrorMessage(error);
          for (const modelId of selectedModels) {
            dispatch(setModelError({ modelId, error: message }));
          }
          dispatch(setJudgeError());
          throw error;
        }
      } finally {
        window.clearInterval(flushTimer);

        if (controllerRef.current === controller) {
          flushPending();
          controllerRef.current = null;
          if (conversationId) {
            await Promise.all([
              queryClient.invalidateQueries({
                queryKey: queryKeys.conversation(conversationId),
              }),
              queryClient.invalidateQueries({
                queryKey: queryKeys.conversationHistory(conversationId),
              }),
            ]);
          } else {
            await queryClient.invalidateQueries({
              queryKey: ["conversation"],
            });
          }
          dispatch(resetStream());
        }
      }
    },
    [conversationId, dispatch, judgeModel, queryClient, selectedModels],
  );

  return { sendPrompt, stop };
}
