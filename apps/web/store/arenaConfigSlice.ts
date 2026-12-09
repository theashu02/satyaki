import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  DEFAULT_ARENA_JUDGE_MODEL,
  DEFAULT_ARENA_SELECTED_MODELS,
} from "@/lib/arena/constants";
import { setActiveTool } from "./composerSlice";

export type ResponseMode = "single" | "arena";

export interface ArenaConfigState {
  responseMode: ResponseMode;
  singleModelId: string;
  selectedModels: [string, string, string];
  judgeModel: string;
  blindMode: boolean;
  pinnedResponseId: string | null;
}

const initialState: ArenaConfigState = {
  responseMode: "arena",
  singleModelId: DEFAULT_ARENA_SELECTED_MODELS[0],
  selectedModels: [...DEFAULT_ARENA_SELECTED_MODELS],
  judgeModel: DEFAULT_ARENA_JUDGE_MODEL,
  blindMode: false,
  pinnedResponseId: null,
};

const arenaConfigSlice = createSlice({
  name: "arenaConfig",
  initialState,
  reducers: {
    setResponseMode(state, action: PayloadAction<ResponseMode>) {
      state.responseMode = action.payload;
    },
    toggleResponseMode(state) {
      state.responseMode = state.responseMode === "single" ? "arena" : "single";
    },
    setSingleModelId(state, action: PayloadAction<string>) {
      state.singleModelId = action.payload;
    },
    setSelectedModel(
      state,
      action: PayloadAction<{ index: 0 | 1 | 2; modelId: string }>,
    ) {
      const { index, modelId } = action.payload;
      const existingIndex = state.selectedModels.indexOf(modelId);
      if (existingIndex !== -1 && existingIndex !== index) {
        const previous = state.selectedModels[index];
        state.selectedModels[existingIndex] = previous;
      }
      state.selectedModels[index] = modelId;
    },
    setSelectedModels(state, action: PayloadAction<[string, string, string]>) {
      state.selectedModels = action.payload;
    },
    setJudgeModel(state, action: PayloadAction<string>) {
      state.judgeModel = action.payload;
    },
    toggleBlindMode(state) {
      state.blindMode = !state.blindMode;
    },
    setBlindMode(state, action: PayloadAction<boolean>) {
      state.blindMode = action.payload;
    },
    pinResponse(state, action: PayloadAction<string>) {
      state.pinnedResponseId =
        state.pinnedResponseId === action.payload ? null : action.payload;
    },
    clearPinnedResponse(state) {
      state.pinnedResponseId = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(setActiveTool, (state, action) => {
      if (action.payload === "create-images") {
        state.responseMode = "single";
      }
    });
  },
});

export const {
  clearPinnedResponse,
  pinResponse,
  setBlindMode,
  setJudgeModel,
  setResponseMode,
  setSelectedModel,
  setSelectedModels,
  setSingleModelId,
  toggleBlindMode,
  toggleResponseMode,
} = arenaConfigSlice.actions;
export default arenaConfigSlice.reducer;
