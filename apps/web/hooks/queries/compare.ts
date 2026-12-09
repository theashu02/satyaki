"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  CompareEvent,
  CompareRequest,
  JudgeRanking,
  JudgeVerdict,
  ModelUsage,
} from "@satyaki/types";
import { postCompareStream } from "@/lib/api";
import type { ResponseMode } from "@/store/arenaConfigSlice";
import { queryKeys } from "./keys";

export interface CompareRunSummary {
  conversationId: string;
  assistantMessageId: string;
  mode: ResponseMode;
  models: string[];
  aborted: boolean;
  winnerModel?: string;
  error?: string;
  completedAt: number;
}

export interface CompareMutationVariables {
  conversationId: string;
  assistantMessageId: string;
  mode: ResponseMode;
  payload: CompareRequest;
  signal: AbortSignal;
  onEvent: (event: CompareEvent) => void;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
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

export function parseCompareEvent(value: unknown): CompareEvent {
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

export function isAbortError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return error instanceof DOMException && error.name === "AbortError";
}

export function useCompareMutation() {
  const queryClient = useQueryClient();

  return useMutation<CompareRunSummary, Error, CompareMutationVariables>({
    mutationKey: queryKeys.compare.all,
    mutationFn: async ({
      conversationId,
      assistantMessageId,
      mode,
      payload,
      signal,
      onEvent,
    }) => {
      let winnerModel: string | undefined;

      try {
        const stream = await postCompareStream({ body: payload, signal });
        for await (const rawEvent of stream) {
          if (signal.aborted) {
            return {
              conversationId,
              assistantMessageId,
              mode,
              models: [...(payload.models ?? [])],
              aborted: true,
              winnerModel,
              completedAt: Date.now(),
            };
          }

          const event = parseCompareEvent(rawEvent);
          if (event.event === "judge_result") {
            winnerModel = event.data.winnerModel;
          }
          onEvent(event);
        }

        return {
          conversationId,
          assistantMessageId,
          mode,
          models: [...(payload.models ?? [])],
          aborted: false,
          winnerModel,
          completedAt: Date.now(),
        };
      } catch (error) {
        if (isAbortError(error, signal)) {
          return {
            conversationId,
            assistantMessageId,
            mode,
            models: [...(payload.models ?? [])],
            aborted: true,
            winnerModel,
            completedAt: Date.now(),
          };
        }
        throw error instanceof Error
          ? error
          : new Error("The compare request failed");
      }
    },
    onSuccess: (summary) => {
      queryClient.setQueryData(queryKeys.compare.lastRun(), summary);
    },
    onError: (error, variables) => {
      queryClient.setQueryData<CompareRunSummary>(queryKeys.compare.lastRun(), {
        conversationId: variables.conversationId,
        assistantMessageId: variables.assistantMessageId,
        mode: variables.mode,
        models: [...(variables.payload.models ?? [])],
        aborted: false,
        error: error.message,
        completedAt: Date.now(),
      });
    },
    onSettled: async (_summary, _error, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.health }),
        queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.quotas }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.conversation(variables.conversationId),
        }),
      ]);
    },
  });
}

export function useLastCompareRunQuery() {
  return useQuery<CompareRunSummary | null>({
    queryKey: queryKeys.compare.lastRun(),
    queryFn: () => null,
    enabled: false,
    initialData: null,
    staleTime: Infinity,
  });
}
