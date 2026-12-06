import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { JudgeVerdict } from "@satyaki/types";

export type ModelStreamStatus = "idle" | "streaming" | "done" | "error";
export type JudgeStatus = "idle" | "evaluating" | "done" | "error";

export interface ModelStream {
  text: string;
  status: ModelStreamStatus;
  ttftMs: number | null;
  totalMs: number | null;
  error?: string;
}

export interface ArenaStreamState {
  isStreaming: boolean;
  activePrompt: string | null;
  byModel: Record<string, ModelStream>;
  judge: {
    status: JudgeStatus;
    verdict: JudgeVerdict | null;
  };
}

const initialState: ArenaStreamState = {
  isStreaming: false,
  activePrompt: null,
  byModel: {},
  judge: {
    status: "idle",
    verdict: null,
  },
};

const arenaStreamSlice = createSlice({
  name: "arenaStream",
  initialState,
  reducers: {
    startStream(
      state,
      action: PayloadAction<{ prompt: string; modelIds: string[] }>,
    ) {
      state.isStreaming = true;
      state.activePrompt = action.payload.prompt;
      state.byModel = Object.fromEntries(
        action.payload.modelIds.map((modelId) => [
          modelId,
          {
            text: "",
            status: "streaming" as const,
            ttftMs: null,
            totalMs: null,
          },
        ]),
      );
      state.judge = { status: "idle", verdict: null };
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
        model.ttftMs = action.payload.ttftMs;
      }
    },
    setModelDone(
      state,
      action: PayloadAction<{ modelId: string; totalMs: number }>,
    ) {
      const model = state.byModel[action.payload.modelId];
      if (model) {
        model.status = "done";
        model.totalMs = action.payload.totalMs;
      }
      state.isStreaming =
        Object.values(state.byModel).some(
          ({ status }) => status === "streaming",
        ) || state.judge.status === "evaluating";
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
      state.isStreaming =
        Object.values(state.byModel).some(
          ({ status }) => status === "streaming",
        ) || state.judge.status === "evaluating";
    },
    setJudgeEvaluating(state) {
      state.isStreaming = true;
      state.judge.status = "evaluating";
      state.judge.verdict = null;
    },
    setJudgeVerdict(state, action: PayloadAction<JudgeVerdict>) {
      state.isStreaming = false;
      state.judge.status = "done";
      state.judge.verdict = action.payload;
    },
    setJudgeError(state) {
      state.isStreaming = false;
      state.judge.status = "error";
    },
    resetStream() {
      return initialState;
    },
  },
});

export const {
  flushDeltas,
  resetStream,
  setJudgeError,
  setJudgeEvaluating,
  setJudgeVerdict,
  setModelDone,
  setModelError,
  setModelFirstToken,
  startStream,
} = arenaStreamSlice.actions;

export const selectModelStream =
  (modelId: string) =>
  (state: { arenaStream: ArenaStreamState }): ModelStream | undefined =>
    state.arenaStream.byModel[modelId];

export default arenaStreamSlice.reducer;
