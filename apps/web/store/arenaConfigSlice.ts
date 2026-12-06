import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface ArenaConfigState {
  selectedModels: [string, string, string];
  judgeModel: string;
  blindMode: boolean;
  pinnedResponseId: string | null;
}

const initialState: ArenaConfigState = {
  selectedModels: ["model-1", "model-2", "model-3"],
  judgeModel: "judge-default",
  blindMode: false,
  pinnedResponseId: null,
};

const arenaConfigSlice = createSlice({
  name: "arenaConfig",
  initialState,
  reducers: {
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
      state.pinnedResponseId = action.payload;
    },
    clearPinnedResponse(state) {
      state.pinnedResponseId = null;
    },
  },
});

export const {
  clearPinnedResponse,
  pinResponse,
  setBlindMode,
  setJudgeModel,
  setSelectedModels,
  toggleBlindMode,
} = arenaConfigSlice.actions;
export default arenaConfigSlice.reducer;
