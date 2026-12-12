import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { McpProviderId } from "@satyaki/types";
import type {
  GeminiCanvasArtifact,
  GeminiSettingsTab,
} from "@/types/gemini";

export interface PdfViewerUiState {
  isOpen: boolean;
  chatId: string | null;
  artifactId: string | null;
  selectedVersion: number | null;
  zoom: number;
  panelWidthPx: number;
}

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
  pdfViewer: PdfViewerUiState;
  dismissedSuggestionIds: string[];
}

const initialPdfViewer: PdfViewerUiState = {
  isOpen: false,
  chatId: null,
  artifactId: null,
  selectedVersion: null,
  zoom: 1,
  panelWidthPx: 560,
};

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
  pdfViewer: { ...initialPdfViewer },
  dismissedSuggestionIds: [],
};

const workspaceUiSlice = createSlice({
  name: "workspaceUi",
  initialState,
  reducers: {
    setActiveConversationId(state, action: PayloadAction<string | null>) {
      if (state.activeConversationId !== action.payload) {
        if (state.pdfViewer.chatId && state.pdfViewer.chatId !== action.payload) {
          state.pdfViewer.isOpen = false;
          state.pdfViewer.chatId = null;
          state.pdfViewer.artifactId = null;
          state.pdfViewer.selectedVersion = null;
        }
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
    toggleCanvasOpen(state) {
      state.isCanvasOpen = !state.isCanvasOpen;
    },
    openCanvasArtifact(state, action: PayloadAction<GeminiCanvasArtifact>) {
      state.activeCanvas = action.payload;
      state.isCanvasOpen = true;
      state.pdfViewer.isOpen = false;
    },
    openPdfViewer(
      state,
      action: PayloadAction<{
        chatId: string;
        artifactId: string;
        version?: number | null;
      }>,
    ) {
      state.isCanvasOpen = false;
      state.pdfViewer.isOpen = true;
      state.pdfViewer.chatId = action.payload.chatId;
      state.pdfViewer.artifactId = action.payload.artifactId;
      state.pdfViewer.selectedVersion = action.payload.version ?? null;
    },
    closePdfViewer(state) {
      state.pdfViewer.isOpen = false;
    },
    setPdfSelectedVersion(state, action: PayloadAction<number>) {
      state.pdfViewer.selectedVersion = action.payload;
    },
    setPdfZoom(state, action: PayloadAction<number>) {
      state.pdfViewer.zoom = Math.max(
        0.5,
        Math.min(2.0, Math.round(action.payload * 100) / 100),
      );
    },
    setPdfPanelWidth(state, action: PayloadAction<number>) {
      state.pdfViewer.panelWidthPx = Math.max(
        380,
        Math.min(920, Math.round(action.payload)),
      );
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
      state.pdfViewer = { ...initialPdfViewer };
    },
  },
});

export const {
  clearPendingConnectorProvider,
  closePdfViewer,
  dismissSuggestion,
  openCanvasArtifact,
  openConnectorSetup,
  openPdfViewer,
  resetForNewChat,
  setActiveCanvas,
  setActiveConversationId,
  setActiveGemId,
  setCanvasOpen,
  setIsTemporaryMode,
  setMobileSidebarOpen,
  setPdfPanelWidth,
  setPdfSelectedVersion,
  setPdfZoom,
  setSearchOpen,
  setSettingsTab,
  toggleCanvasOpen,
  toggleDesktopSidebar,
  updateActiveCanvasDraft,
} = workspaceUiSlice.actions;

export default workspaceUiSlice.reducer;
