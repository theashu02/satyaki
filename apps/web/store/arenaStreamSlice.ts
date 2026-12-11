import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type {
  JudgeVerdict,
  McpToolCallEvent,
  WebSearchMode,
  WebSearchResultData,
} from "@satyaki/types";
import type { GeminiWebSearchState } from "@/types/gemini";

export type ModelStreamStatus = "idle" | "streaming" | "done" | "error";
export type JudgeStatus = "idle" | "evaluating" | "done" | "error";

export interface ModelUsageMetrics {
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface ModelStream {
  text: string;
  status: ModelStreamStatus;
  ttftMs: number | null;
  totalMs: number | null;
  usage?: ModelUsageMetrics;
  error?: string;
}

export interface ArenaToolCallEntry extends McpToolCallEvent {
  modelId: string;
}

export interface ArenaStreamState {
  isStreaming: boolean;
  activePrompt: string | null;
  activeConversationId: string | null;
  activeMessageId: string | null;
  models: string[];
  byModel: Record<string, ModelStream>;
  webSearch: GeminiWebSearchState | null;
  mcpToolCalls: ArenaToolCallEntry[];
  judge: {
    status: JudgeStatus;
    verdict: JudgeVerdict | null;
    error?: string;
  };
}

const initialState: ArenaStreamState = {
  isStreaming: false,
  activePrompt: null,
  activeConversationId: null,
  activeMessageId: null,
  models: [],
  byModel: {},
  webSearch: null,
  mcpToolCalls: [],
  judge: {
    status: "idle",
    verdict: null,
    error: undefined,
  },
};

const arenaStreamSlice = createSlice({
  name: "arenaStream",
  initialState,
  reducers: {
    startStream(
      state,
      action: PayloadAction<{
        prompt: string;
        models: readonly string[];
        conversationId?: string | null;
        messageId?: string | null;
        webSearch?: GeminiWebSearchState | null;
      }>,
    ) {
      state.isStreaming = true;
      state.activePrompt = action.payload.prompt;
      state.activeConversationId = action.payload.conversationId ?? null;
      state.activeMessageId = action.payload.messageId ?? null;
      state.models = [...action.payload.models];
      state.webSearch = action.payload.webSearch ?? null;
      state.mcpToolCalls = [];
      state.byModel = Object.fromEntries(
        action.payload.models.map((modelId) => [
          modelId,
          {
            text: "",
            status: "streaming" as const,
            ttftMs: null,
            totalMs: null,
            usage: undefined,
            error: undefined,
          },
        ]),
      );
      state.judge = {
        status: "idle",
        verdict: null,
        error: undefined,
      };
    },
    setWebSearchStatus(
      state,
      action: PayloadAction<{
        status: GeminiWebSearchState["status"];
        queries?: string[];
        provider?: string;
        mode?: WebSearchMode;
        error?: string;
      }>,
    ) {
      const current = state.webSearch ?? {
        status: action.payload.status,
        queries: [],
        sources: [],
        truncated: false,
      };
      state.webSearch = {
        ...current,
        status: action.payload.status,
        queries: action.payload.queries ?? current.queries,
        ...(action.payload.provider !== undefined
          ? { provider: action.payload.provider }
          : {}),
        ...(action.payload.mode !== undefined
          ? { mode: action.payload.mode }
          : {}),
        ...(action.payload.error !== undefined
          ? { error: action.payload.error }
          : {}),
      };
    },
    setWebSearchResults(state, action: PayloadAction<WebSearchResultData>) {
      const hasResults =
        action.payload.sources.length > 0 || Boolean(action.payload.answer?.trim());
      state.webSearch = {
        status: hasResults ? "done" : "empty",
        queries: action.payload.queries,
        sources: action.payload.sources,
        truncated: action.payload.truncated,
        ...(action.payload.answer !== undefined
          ? { answer: action.payload.answer }
          : {}),
        ...(action.payload.provider !== undefined
          ? { provider: action.payload.provider }
          : {}),
        ...(action.payload.mode !== undefined
          ? { mode: action.payload.mode }
          : {}),
      };
    },
    upsertMcpToolCall(state, action: PayloadAction<ArenaToolCallEntry>) {
      const idx = state.mcpToolCalls.findIndex(
        (item) =>
          item.modelId === action.payload.modelId &&
          item.callId === action.payload.callId,
      );
      if (idx >= 0) {
        state.mcpToolCalls[idx] = action.payload;
      } else {
        state.mcpToolCalls.push(action.payload);
      }
    },
    flushDeltas(state, action: PayloadAction<Record<string, string>>) {
      for (const [modelId, delta] of Object.entries(action.payload)) {
        const model = state.byModel[modelId];
        if (model && model.status === "streaming") {
          model.text += delta;
        }
      }
    },
    setModelFirstToken(
      state,
      action: PayloadAction<{ modelId: string; ttftMs: number }>,
    ) {
      const model = state.byModel[action.payload.modelId];
      if (model && model.ttftMs === null) {
        model.ttftMs = Math.round(action.payload.ttftMs);
      }
    },
    setModelDone(
      state,
      action: PayloadAction<{
        modelId: string;
        ttftMs?: number;
        totalMs: number;
        usage?: ModelUsageMetrics;
      }>,
    ) {
      const model = state.byModel[action.payload.modelId];
      if (model) {
        model.status = "done";
        model.totalMs = action.payload.totalMs;
        if (typeof action.payload.ttftMs === "number") {
          model.ttftMs = action.payload.ttftMs;
        }
        if (action.payload.usage) {
          model.usage = action.payload.usage;
        }
      }
    },
    setModelError(
      state,
      action: PayloadAction<{ modelId: string; error: string }>,
    ) {
      const model = state.byModel[action.payload.modelId];
      if (model) {
        model.status = "error";
        model.error = action.payload.error;
      }
    },
    setJudgeEvaluating(state) {
      state.isStreaming = true;
      state.judge.status = "evaluating";
      state.judge.verdict = null;
      state.judge.error = undefined;
    },
    setJudgeVerdict(state, action: PayloadAction<JudgeVerdict>) {
      state.judge.status = "done";
      state.judge.verdict = action.payload;
      state.judge.error = undefined;
    },
    setJudgeError(state, action: PayloadAction<string | undefined>) {
      state.judge.status = "error";
      state.judge.error = action.payload ?? "Judge evaluation failed.";
    },
    finishStream(state) {
      state.isStreaming = false;
      if (
        state.webSearch &&
        (state.webSearch.status === "preparing" ||
          state.webSearch.status === "searching")
      ) {
        state.webSearch.status = "cancelled";
      }
      for (const toolCall of state.mcpToolCalls) {
        if (toolCall.status === "calling") {
          toolCall.status = "error";
          toolCall.error = "Cancelled before completion.";
        }
      }
      for (const model of Object.values(state.byModel)) {
        if (model.status === "streaming") {
          model.status = model.text.length > 0 ? "done" : "idle";
        }
      }
    },
    resetStream() {
      return initialState;
    },
  },
});

export const {
  finishStream,
  flushDeltas,
  resetStream,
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
} = arenaStreamSlice.actions;

export const selectModelStream =
  (modelId: string) =>
  (state: { arenaStream: ArenaStreamState }): ModelStream | undefined =>
    state.arenaStream.byModel[modelId];

export default arenaStreamSlice.reducer;
