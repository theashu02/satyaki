export interface SseEvent<TName extends string = string, TData = unknown> {
  event: TName;
  data: TData;
  id?: string;
}

export interface JudgeVerdict {
  winnerModelId: string | null;
  scores: Record<string, number>;
  reasoning: string;
}

export interface CompareRequest {
  prompt: string;
  conversationId?: string;
  modelIds: [string, string, string];
  judgeModel: string;
}

export type CompareEvent =
  | SseEvent<"model_delta", { modelId: string; delta: string }>
  | SseEvent<"model_done", { modelId: string; totalMs: number }>
  | SseEvent<"model_error", { modelId: string; error: string }>
  | SseEvent<"judge_start", Record<string, never>>
  | SseEvent<"judge_result", { verdict: JudgeVerdict }>;
