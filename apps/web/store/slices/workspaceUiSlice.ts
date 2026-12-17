import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { McpProviderId } from "@satyaki/types";
import {
  clampSidePanelWidth,
  DEFAULT_SIDE_PANEL_WIDTH_PX,
} from "@/common/config/sidePanel";
import type {
  GeminiCanvasArtifact,
  GeminiSettingsTab,
} from "@/common/types";

export interface WorkspaceUiState {
  activeConversationId: string | null;
  activeGemId: string | null;
  isTemporaryMode: boolean;
  isDesktopSidebarExpanded: boolean;
  isMobileSidebarOpen: boolean;
  isSearchOpen: boolean;
  settingsTab: GeminiSettingsTab | null;
  pendingConnectorProviderId: McpProviderId | null;
  activeCanvas: GeminiCanvasArtifact | null;
  isCanvasOpen: boolean;
  canvasPanelWidthPx: number;
  activeSourcesMessageId: string | null;
  isSourcesPanelCollapsed: boolean;
  isMobileSourcesSheetOpen: boolean;
  dismissedSuggestionIds: string[];
}

const initialCanvasPanelWidthPx = DEFAULT_SIDE_PANEL_WIDTH_PX;

const initialState: WorkspaceUiState = {
  activeConversationId: null,
  activeGemId: null,
  isTemporaryMode: false,
  isDesktopSidebarExpanded: false,
  isMobileSidebarOpen: false,
  isSearchOpen: false,
  settingsTab: null,
  pendingConnectorProviderId: null,
  activeCanvas: null,
  isCanvasOpen: false,
  canvasPanelWidthPx: initialCanvasPanelWidthPx,
  activeSourcesMessageId: null,
  isSourcesPanelCollapsed: false,
  isMobileSourcesSheetOpen: false,
  dismissedSuggestionIds: [],
};

const workspaceUiSlice = createSlice({
  name: "workspaceUi",
  initialState,
  reducers: {
    setActiveConversationId(state, action: PayloadAction<string | null>) {
      if (state.activeConversationId !== action.payload) {
        state.activeSourcesMessageId = null;
        state.isMobileSourcesSheetOpen = false;
      }
      state.activeConversationId = action.payload;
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
      if (action.payload !== "apps") {
        state.pendingConnectorProviderId = null;
      }
    },
    openConnectorSetup(state, action: PayloadAction<McpProviderId>) {
      state.settingsTab = "apps";
      state.pendingConnectorProviderId = action.payload;
    },
    clearPendingConnectorProvider(state) {
      state.pendingConnectorProviderId = null;
    },
    setActiveCanvas(state, action: PayloadAction<GeminiCanvasArtifact | null>) {
      state.activeCanvas = action.payload;
    },
    setCanvasOpen(state, action: PayloadAction<boolean>) {
      state.isCanvasOpen = action.payload;
    },
    setCanvasPanelWidth(state, action: PayloadAction<number>) {
      state.canvasPanelWidthPx = clampSidePanelWidth(action.payload);
    },
    toggleCanvasOpen(state) {
      state.isCanvasOpen = !state.isCanvasOpen;
    },
    openCanvasArtifact(state, action: PayloadAction<GeminiCanvasArtifact>) {
      state.activeCanvas = action.payload;
      state.isCanvasOpen = true;
      state.isMobileSourcesSheetOpen = false;
    },
    setSourcesPanelCollapsed(state, action: PayloadAction<boolean>) {
      state.isSourcesPanelCollapsed = action.payload;
    },
    setMobileSourcesSheetOpen(state, action: PayloadAction<boolean>) {
      state.isMobileSourcesSheetOpen = action.payload;
    },
    openSourcesForMessage(
      state,
      action: PayloadAction<{ messageId: string; openSheet?: boolean }>,
    ) {
      state.activeSourcesMessageId = action.payload.messageId;
      state.isSourcesPanelCollapsed = false;
      if (action.payload.openSheet) {
        state.isMobileSourcesSheetOpen = true;
      }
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
      state.activeGemId = null;
      state.isCanvasOpen = false;
      state.activeCanvas = null;
      state.canvasPanelWidthPx = initialCanvasPanelWidthPx;
      state.activeSourcesMessageId = null;
      state.isSourcesPanelCollapsed = false;
      state.isMobileSourcesSheetOpen = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(
        (action) => action.type === "pdfWorkspace/openPdfDocument",
        (state) => {
          state.isCanvasOpen = false;
          state.isMobileSourcesSheetOpen = false;
        },
      )
      .addMatcher(
        (action) =>
          action.type === "chatStream/setWebSearchResults" ||
          action.type === "conversations/setAssistantWebSearchResults" ||
          (action.type === "chatStream/setWebSearchStatus" &&
            (action as { payload?: { status?: string } }).payload?.status ===
              "error"),
        (state) => {
          state.activeSourcesMessageId = null;
          state.isSourcesPanelCollapsed = false;
        },
      );
  },
});

export const {
  clearPendingConnectorProvider,
  dismissSuggestion,
  openCanvasArtifact,
  openConnectorSetup,
  openSourcesForMessage,
  resetForNewChat,
  setActiveCanvas,
  setActiveConversationId,
  setActiveGemId,
  setCanvasOpen,
  setCanvasPanelWidth,
  setIsTemporaryMode,
  setMobileSidebarOpen,
  setMobileSourcesSheetOpen,
  setSearchOpen,
  setSettingsTab,
  setSourcesPanelCollapsed,
  toggleCanvasOpen,
  toggleDesktopSidebar,
  updateActiveCanvasDraft,
} = workspaceUiSlice.actions;

export default workspaceUiSlice.reducer;
