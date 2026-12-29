import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ImageAspectRatio, WebSearchMode } from "@satyaki/types";
import {
  DEFAULT_CHAT_MODEL_ID,
  GEMINI_MODELS,
  OPENROUTER_FREE_MODEL_ID,
} from "@/common/config/models";
import type {
  GeminiAttachment,
  GeminiComposerMode,
  GeminiModelId,
  GeminiToolId,
  KnowledgeBaseRetrievalMode,
} from "@/common/types";

export interface ComposerState {
  selectedModel: GeminiModelId;
  chatModelId: string;
  composerMode: GeminiComposerMode;
  activeTool: GeminiToolId | null;
  draft: string;
  draftRevision: number;
  dictationTranscript: string;
  attachments: GeminiAttachment[];
  isStreaming: boolean;
  imageAspectRatio: ImageAspectRatio;
  imageSteps: number;
  webSearchMode: WebSearchMode;
  enabledConnectorIds: string[];
  excludedConnectorIds: string[];
  unlinkedEditConversationId: string | null;
  pendingPdfChatId: string | null;
  knowledgeBaseVision: boolean;
  knowledgeBaseRetrievalMode: KnowledgeBaseRetrievalMode;
}

const initialState: ComposerState = {
  selectedModel: "neon",
  chatModelId: DEFAULT_CHAT_MODEL_ID,
  composerMode: "chat",
  activeTool: null,
  draft: "",
  draftRevision: 0,
  dictationTranscript: "",
  attachments: [],
  isStreaming: false,
  imageAspectRatio: "1:1",
  imageSteps: 4,
  webSearchMode: "fast",
  enabledConnectorIds: [],
  excludedConnectorIds: [],
  unlinkedEditConversationId: null,
  pendingPdfChatId: null,
  knowledgeBaseVision: false,
  knowledgeBaseRetrievalMode: "hybrid",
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
    setChatModelId(state, action: PayloadAction<string>) {
      state.chatModelId = action.payload;
    },
    setComposerMode(state, action: PayloadAction<GeminiComposerMode>) {
      state.composerMode = action.payload;
    },
    setActiveTool(state, action: PayloadAction<GeminiToolId | null>) {
      state.activeTool = action.payload;
      if (action.payload === "web-search") {
        state.chatModelId = OPENROUTER_FREE_MODEL_ID;
      }
    },
    setDraft(state, action: PayloadAction<string>) {
      state.draft = action.payload;
      state.draftRevision += 1;
    },
    setDictationTranscript(state, action: PayloadAction<string>) {
      state.dictationTranscript = action.payload;
    },
    commitDictationTranscript(state) {
      if (!state.dictationTranscript) return;
      state.draft = state.dictationTranscript;
      state.draftRevision += 1;
      state.dictationTranscript = "";
    },
    clearDictationTranscript(state) {
      state.dictationTranscript = "";
    },
    addAttachments(state, action: PayloadAction<GeminiAttachment[]>) {
      state.attachments.push(...action.payload);
    },
    updateAttachment(
      state,
      action: PayloadAction<{
        id: string;
        patch: Partial<GeminiAttachment>;
      }>,
    ) {
      const target = state.attachments.find(
        (item) => item.id === action.payload.id,
      );
      if (target) {
        Object.assign(target, action.payload.patch);
      }
    },
    removeAttachment(state, action: PayloadAction<string>) {
      state.attachments = state.attachments.filter(
        (item) => item.id !== action.payload,
      );
    },
    clearAttachments(state) {
      state.attachments = [];
      state.pendingPdfChatId = null;
    },
    setPendingPdfChatId(state, action: PayloadAction<string | null>) {
      state.pendingPdfChatId = action.payload;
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
    setEnabledConnectorIds(state, action: PayloadAction<string[]>) {
      state.enabledConnectorIds = Array.from(new Set(action.payload));
      if (
        state.enabledConnectorIds.length > 0 &&
        state.activeTool === "web-search"
      ) {
        state.activeTool = null;
      }
    },
    toggleEnabledConnectorId(state, action: PayloadAction<string>) {
      const id = action.payload;
      if (state.enabledConnectorIds.includes(id)) {
        state.enabledConnectorIds = state.enabledConnectorIds.filter(
          (item) => item !== id,
        );
      } else {
        state.enabledConnectorIds.push(id);
        if (state.activeTool === "web-search") {
          state.activeTool = null;
        }
      }
    },
    enableConnectorId(state, action: PayloadAction<string>) {
      const id = action.payload;
      state.excludedConnectorIds = state.excludedConnectorIds.filter(
        (item) => item !== id,
      );
      if (!state.enabledConnectorIds.includes(id)) {
        state.enabledConnectorIds.push(id);
      }
      if (state.activeTool === "web-search") {
        state.activeTool = null;
      }
    },
    disableConnectorId(state, action: PayloadAction<string>) {
      const id = action.payload;
      state.enabledConnectorIds = state.enabledConnectorIds.filter(
        (item) => item !== id,
      );
      if (!state.excludedConnectorIds.includes(id)) {
        state.excludedConnectorIds.push(id);
      }
    },
    setUnlinkedEditConversationId(state, action: PayloadAction<string | null>) {
      state.unlinkedEditConversationId = action.payload;
    },
    setKnowledgeBaseVision(state, action: PayloadAction<boolean>) {
      state.knowledgeBaseVision = action.payload;
    },
    setKnowledgeBaseRetrievalMode(
      state,
      action: PayloadAction<KnowledgeBaseRetrievalMode>,
    ) {
      state.knowledgeBaseRetrievalMode = action.payload;
    },
    resetComposerInput(state) {
      state.activeTool = null;
      state.draft = "";
      state.draftRevision += 1;
      state.dictationTranscript = "";
      state.attachments = [];
      state.unlinkedEditConversationId = null;
      state.pendingPdfChatId = null;
    },
  },
});

export const {
  addAttachments,
  clearAttachments,
  clearDictationTranscript,
  commitDictationTranscript,
  cycleSelectedModel,
  disableConnectorId,
  enableConnectorId,
  removeAttachment,
  resetComposerInput,
  setActiveTool,
  setChatModelId,
  setComposerMode,
  setDictationTranscript,
  setDraft,
  setEnabledConnectorIds,
  setImageAspectRatio,
  setImageSteps,
  setIsStreaming,
  setKnowledgeBaseRetrievalMode,
  setKnowledgeBaseVision,
  setPendingPdfChatId,
  setUnlinkedEditConversationId,
  setWebSearchMode,
  toggleEnabledConnectorId,
  updateAttachment,
} = composerSlice.actions;

export default composerSlice.reducer;
