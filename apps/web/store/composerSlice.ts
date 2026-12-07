import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { GEMINI_MODELS } from "@/lib/gemini/constants";
import type {
  GeminiAttachment,
  GeminiComposerMode,
  GeminiModelId,
  GeminiToolId,
} from "@/types/gemini";

export interface ComposerState {
  selectedModel: GeminiModelId;
  composerMode: GeminiComposerMode;
  activeTool: GeminiToolId | null;
  draft: string;
  attachments: GeminiAttachment[];
  isStreaming: boolean;
}

const initialState: ComposerState = {
  selectedModel: "neon",
  composerMode: "chat",
  activeTool: null,
  draft: "",
  attachments: [],
  isStreaming: false,
};

const composerSlice = createSlice({
  name: "composer",
  initialState,
  reducers: {
    setSelectedModel(state, action: PayloadAction<GeminiModelId>) {
      state.selectedModel = action.payload;
    },
    cycleSelectedModel(state) {
      const idx = GEMINI_MODELS.findIndex((m) => m.id === state.selectedModel);
      const next = GEMINI_MODELS[(idx + 1) % GEMINI_MODELS.length];
      if (next) {
        state.selectedModel = next.id;
      }
    },
    setComposerMode(state, action: PayloadAction<GeminiComposerMode>) {
      state.composerMode = action.payload;
    },
    setActiveTool(state, action: PayloadAction<GeminiToolId | null>) {
      state.activeTool = action.payload;
    },
    setDraft(state, action: PayloadAction<string>) {
      state.draft = action.payload;
    },
    addAttachments(state, action: PayloadAction<GeminiAttachment[]>) {
      state.attachments.push(...action.payload);
    },
    removeAttachment(state, action: PayloadAction<string>) {
      state.attachments = state.attachments.filter(
        (item) => item.id !== action.payload,
      );
    },
    clearAttachments(state) {
      state.attachments = [];
    },
    setIsStreaming(state, action: PayloadAction<boolean>) {
      state.isStreaming = action.payload;
    },
    resetComposerInput(state) {
      state.activeTool = null;
      state.draft = "";
      state.attachments = [];
    },
  },
});

export const {
  addAttachments,
  clearAttachments,
  cycleSelectedModel,
  removeAttachment,
  resetComposerInput,
  setActiveTool,
  setComposerMode,
  setDraft,
  setIsStreaming,
  setSelectedModel,
} = composerSlice.actions;

export default composerSlice.reducer;
