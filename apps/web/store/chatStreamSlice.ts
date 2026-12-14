import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type {
  DocumentToolStatusEvent,
  McpToolCallEvent,
  WebSearchMode,
  WebSearchResultData,
} from "@satyaki/types";
import type { GeminiWebSearchState } from "@/types/gemini";

export type ModelStreamStatus = "idle" | "streaming" | "done" | "error";

export interface ModelUsageMetrics {
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface StreamToolCallEntry extends McpToolCallEvent {
  modelId: string;
}

export interface ChatStreamState {
  isStreaming: boolean;
  activePrompt: string | null;
  activeConversationId: string | null;
  activeMessageId: string | null;
  modelId: string | null;
  status: ModelStreamStatus;
  ttftMs: number | null;
  totalMs: number | null;
  usage?: ModelUsageMetrics;
  error?: string;
  webSearch: GeminiWebSearchState | null;
  mcpToolCalls: StreamToolCallEntry[];
  documentStatus: DocumentToolStatusEvent | null;
}

const initialState: ChatStreamState = {
  isStreaming: false,
  activePrompt: null,
  activeConversationId: null,
  activeMessageId: null,
  modelId: null,
  status: "idle",
  ttftMs: null,
  totalMs: null,
  usage: undefined,
  error: undefined,
  webSearch: null,
  mcpToolCalls: [],
  documentStatus: null,
};

const chatStreamSlice = createSlice({
  name: "chatStream",
  initialState,
  reducers: {
    startStream(
      state,
      action: PayloadAction<{
        prompt: string;
        modelId: string;
        conversationId?: string | null;
        messageId?: string | null;
        webSearch?: GeminiWebSearchState | null;
      }>,
    ) {
      state.isStreaming = true;
      state.activePrompt = action.payload.prompt;
      state.activeConversationId = action.payload.conversationId ?? null;
      state.activeMessageId = action.payload.messageId ?? null;
      state.modelId = action.payload.modelId;
      state.status = "streaming";
      state.ttftMs = null;
      state.totalMs = null;
      state.usage = undefined;
      state.error = undefined;
      state.webSearch = action.payload.webSearch ?? null;
      state.mcpToolCalls = [];
      state.documentStatus = null;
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
        action.payload.sources.length > 0 ||
        Boolean(action.payload.answer?.trim());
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
    upsertMcpToolCall(state, action: PayloadAction<StreamToolCallEntry>) {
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
    setDocumentStatus(
      state,
      action: PayloadAction<DocumentToolStatusEvent | null>,
    ) {
      state.documentStatus = action.payload;
    },
    setModelFirstToken(state, action: PayloadAction<{ ttftMs: number }>) {
      if (state.ttftMs === null) {
        state.ttftMs = Math.round(action.payload.ttftMs);
      }
    },
    setModelDone(
      state,
      action: PayloadAction<{
        ttftMs?: number;
        totalMs: number;
        usage?: ModelUsageMetrics;
      }>,
    ) {
      state.status = "done";
      state.totalMs = action.payload.totalMs;
      if (typeof action.payload.ttftMs === "number") {
        state.ttftMs = action.payload.ttftMs;
      }
      if (action.payload.usage) {
        state.usage = action.payload.usage;
      }
    },
    setModelError(state, action: PayloadAction<{ error: string }>) {
      state.status = "error";
      state.error = action.payload.error;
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
      if (state.status === "streaming") {
        state.status = "done";
      }
      if (
        state.documentStatus &&
        state.documentStatus.status !== "ready" &&
        state.documentStatus.status !== "failed"
      ) {
        state.documentStatus = null;
      }
    },
    resetStream() {
      return initialState;
    },
  },
});

export const {
  finishStream,
  resetStream,
  setDocumentStatus,
  setModelDone,
  setModelError,
  setModelFirstToken,
  setWebSearchResults,
  setWebSearchStatus,
  startStream,
  upsertMcpToolCall,
} = chatStreamSlice.actions;

export default chatStreamSlice.reducer;
