export interface SseEvent<TName extends string = string, TData = unknown> {
  event: TName;
  data: TData;
  id?: string;
}

export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface JudgeRanking {
  modelId: string;
  rank: number;
  accuracyScore: number;
  clarityScore: number;
  rationale: string;
}

export interface JudgeVerdict {
  judgeModel: string;
  winnerModel: string;
  summary: string;
  rankings: JudgeRanking[];
}

export interface CompareRequest {
  prompt: string;
  models?: [string, string, string];
  judgeModel?: string;
}

export type CompareEvent =
  | SseEvent<"model_delta", { modelId: string; delta: string }>
  | SseEvent<
      "model_done",
      {
        modelId: string;
        ttftMs: number;
        totalMs: number;
        usage: ModelUsage;
      }
    >
  | SseEvent<"model_error", { modelId: string; error: string }>
  | SseEvent<"judge_start", { judgeModel: string }>
  | SseEvent<"judge_result", JudgeVerdict>
  | SseEvent<"judge_error", { error: string }>
  | SseEvent<"done", Record<string, never>>;
