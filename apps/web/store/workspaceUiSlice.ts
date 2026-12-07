import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type {
  GeminiCanvasArtifact,
  GeminiSettingsTab,
  GeminiViewMode,
} from "@/types/gemini";

export interface WorkspaceUiState {
  activeConversationId: string | null;
  activeView: GeminiViewMode;
  activeGemId: string | null;
  isTemporaryMode: boolean;
  isDesktopSidebarExpanded: boolean;
  isMobileSidebarOpen: boolean;
  isSearchOpen: boolean;
  settingsTab: GeminiSettingsTab | null;
  activeCanvas: GeminiCanvasArtifact | null;
  isCanvasOpen: boolean;
  dismissedSuggestionIds: string[];
}

const initialState: WorkspaceUiState = {
  activeConversationId: null,
  activeView: "chat",
  activeGemId: null,
  isTemporaryMode: false,
  isDesktopSidebarExpanded: false,
  isMobileSidebarOpen: false,
  isSearchOpen: false,
  settingsTab: null,
  activeCanvas: null,
  isCanvasOpen: false,
  dismissedSuggestionIds: [],
};

const workspaceUiSlice = createSlice({
  name: "workspaceUi",
  initialState,
  reducers: {
    setActiveConversationId(state, action: PayloadAction<string | null>) {
      state.activeConversationId = action.payload;
    },
    setActiveView(state, action: PayloadAction<GeminiViewMode>) {
      state.activeView = action.payload;
    },
    setActiveGemId(state, action: PayloadAction<string | null>) {
      state.activeGemId = action.payload;
    },
    setIsTemporaryMode(state, action: PayloadAction<boolean>) {
      state.isTemporaryMode = action.payload;
    },
    toggleDesktopSidebar(state) {
      state.isDesktopSidebarExpanded = !state.isDesktopSidebarExpanded;
    },
    setMobileSidebarOpen(state, action: PayloadAction<boolean>) {
      state.isMobileSidebarOpen = action.payload;
    },
    setSearchOpen(state, action: PayloadAction<boolean>) {
      state.isSearchOpen = action.payload;
    },
    setSettingsTab(state, action: PayloadAction<GeminiSettingsTab | null>) {
      state.settingsTab = action.payload;
    },
    setActiveCanvas(state, action: PayloadAction<GeminiCanvasArtifact | null>) {
      state.activeCanvas = action.payload;
    },
    setCanvasOpen(state, action: PayloadAction<boolean>) {
      state.isCanvasOpen = action.payload;
    },
    toggleCanvasOpen(state) {
      state.isCanvasOpen = !state.isCanvasOpen;
    },
    openCanvasArtifact(state, action: PayloadAction<GeminiCanvasArtifact>) {
      state.activeCanvas = action.payload;
      state.isCanvasOpen = true;
    },
    updateActiveCanvasDraft(
      state,
      action: PayloadAction<{ content: string; updatedAt: number }>,
    ) {
      if (!state.activeCanvas) return;
      state.activeCanvas.content = action.payload.content;
      state.activeCanvas.updatedAt = action.payload.updatedAt;
    },
    dismissSuggestion(state, action: PayloadAction<string>) {
      if (!state.dismissedSuggestionIds.includes(action.payload)) {
        state.dismissedSuggestionIds.push(action.payload);
      }
    },
    resetForNewChat(state) {
      state.activeConversationId = null;
      state.activeView = "chat";
      state.activeGemId = null;
      state.isCanvasOpen = false;
      state.activeCanvas = null;
    },
  },
});

export const {
  dismissSuggestion,
  openCanvasArtifact,
  resetForNewChat,
  setActiveCanvas,
  setActiveConversationId,
  setActiveGemId,
  setActiveView,
  setCanvasOpen,
  setIsTemporaryMode,
  setMobileSidebarOpen,
  setSearchOpen,
  setSettingsTab,
  toggleCanvasOpen,
  toggleDesktopSidebar,
  updateActiveCanvasDraft,
} = workspaceUiSlice.actions;

export default workspaceUiSlice.reducer;
