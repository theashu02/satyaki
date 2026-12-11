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

export interface WebSearchSource {
  url: string;
  title?: string;
  snippet?: string;
  publishedAt?: string;
}

export type WebSearchMode = "turbo" | "fast" | "basic" | "advanced";

export type WebSearchStatus =
  | "idle"
  | "preparing"
  | "searching"
  | "done"
  | "empty"
  | "error"
  | "cancelled";

export interface WebSearchResultData {
  queries: string[];
  sources: WebSearchSource[];
  truncated: boolean;
  answer?: string;
  provider?: string;
  mode?: WebSearchMode;
}

export interface CompareRequest {
  prompt: string;
  models?: string[];
  judgeModel?: string;
  webSearch?: boolean;
  searchQuery?: string;
  searchMode?: WebSearchMode;
}

export type CompareEvent =
  | SseEvent<
      "search_status",
      {
        status: "preparing" | "searching" | "done" | "empty" | "error";
        queries: string[];
        provider?: string;
        mode?: WebSearchMode;
        error?: string;
      }
    >
  | SseEvent<"search_results", WebSearchResultData>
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

export type ImageAspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

export interface GenerateImageRequest {
  prompt: string;
  steps?: number;
  aspectRatio?: ImageAspectRatio;
}

export interface ImageEditHistoryTurn {
  role: "user" | "model";
  prompt?: string;
  imageUrl?: string | null;
}

export interface ImageEditRequest {
  prompt: string;
  aspectRatio?: ImageAspectRatio;
  sourceImage?: {
    base64: string;
    mimeType: string;
  };
  sourceImageUrl?: string;
  previousInteractionId?: string;
  history?: ImageEditHistoryTurn[];
}

export interface ImageEditResponse {
  id: string;
  imageUrl?: string;
  base64?: string;
  mimeType: string;
  interactionId?: string;
  model: string;
  refinedPrompt?: string;
}

export type ImageGenerationStage =
  | "refining"
  | "generating"
  | "uploading"
  | "complete"
  | "error";

export type ImageStreamEvent =
  | { stage: "refining"; id: string }
  | { stage: "generating"; id: string; refinedPrompt: string }
  | { stage: "uploading"; id: string }
  | {
      stage: "complete";
      id: string;
      imageUrl: string;
      key: string;
      originalPrompt: string;
      refinedPrompt: string;
    }
  | { stage: "error"; id: string; message: string };
