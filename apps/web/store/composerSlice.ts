import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ImageAspectRatio, WebSearchMode } from "@satyaki/types";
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
  draftRevision: number;
  attachments: GeminiAttachment[];
  isStreaming: boolean;
  imageAspectRatio: ImageAspectRatio;
  imageSteps: number;
  webSearchMode: WebSearchMode;
  unlinkedEditConversationId: string | null;
}

const initialState: ComposerState = {
  selectedModel: "neon",
  composerMode: "chat",
  activeTool: null,
  draft: "",
  draftRevision: 0,
  attachments: [],
  isStreaming: false,
  imageAspectRatio: "1:1",
  imageSteps: 4,
  webSearchMode: "fast",
  unlinkedEditConversationId: null,
};

const composerSlice = createSlice({
  name: "composer",
  initialState,
  reducers: {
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
      state.draftRevision += 1;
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
    setImageAspectRatio(state, action: PayloadAction<ImageAspectRatio>) {
      state.imageAspectRatio = action.payload;
    },
    setImageSteps(state, action: PayloadAction<number>) {
      state.imageSteps = Math.min(8, Math.max(1, Math.trunc(action.payload)));
    },
    setWebSearchMode(state, action: PayloadAction<WebSearchMode>) {
      state.webSearchMode = action.payload;
    },
    setUnlinkedEditConversationId(state, action: PayloadAction<string | null>) {
      state.unlinkedEditConversationId = action.payload;
    },
    resetComposerInput(state) {
      state.activeTool = null;
      state.draft = "";
      state.draftRevision += 1;
      state.attachments = [];
      state.unlinkedEditConversationId = null;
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
  setImageAspectRatio,
  setImageSteps,
  setIsStreaming,
  setUnlinkedEditConversationId,
  setWebSearchMode,
} = composerSlice.actions;

export default composerSlice.reducer;
