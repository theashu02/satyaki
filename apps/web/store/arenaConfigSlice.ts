import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  DEFAULT_ARENA_JUDGE_MODEL,
  DEFAULT_ARENA_SELECTED_MODELS,
  OPENROUTER_FREE_MODEL_ID,
} from "@/lib/arena/constants";
import {
  addAttachments,
  enableConnectorId,
  setActiveTool,
  setEnabledConnectorIds,
  toggleEnabledConnectorId,
} from "./composerSlice";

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
    setJudgeModel(state, action: PayloadAction<string>) {
      state.judgeModel = action.payload;
    },
    toggleBlindMode(state) {
      state.blindMode = !state.blindMode;
    },
    pinResponse(state, action: PayloadAction<string>) {
      state.pinnedResponseId =
        state.pinnedResponseId === action.payload ? null : action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(setActiveTool, (state, action) => {
      if (action.payload === null) return;
      state.responseMode = "single";
      if (action.payload === "web-search") {
        state.singleModelId = OPENROUTER_FREE_MODEL_ID;
      }
    });
    builder.addCase(enableConnectorId, (state) => {
      state.responseMode = "single";
    });
    builder.addCase(toggleEnabledConnectorId, (state) => {
      state.responseMode = "single";
    });
    builder.addCase(setEnabledConnectorIds, (state, action) => {
      if (action.payload.length > 0) {
        state.responseMode = "single";
      }
    });
    builder.addCase(addAttachments, (state, action) => {
      if (
        action.payload.some(
          (att) => att.mimeType === "application/pdf" || Boolean(att.pdfJobId),
        )
      ) {
        state.responseMode = "single";
      }
    });
  },
});

export const {
  pinResponse,
  setJudgeModel,
  setResponseMode,
  setSelectedModel,
  setSingleModelId,
  toggleBlindMode,
} = arenaConfigSlice.actions;
export default arenaConfigSlice.reducer;
