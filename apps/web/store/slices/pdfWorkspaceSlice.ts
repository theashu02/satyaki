import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  clampSidePanelWidth,
  DEFAULT_SIDE_PANEL_WIDTH_PX,
} from "@/common/config/sidePanel";

export type PdfWorkspaceViewMode = "preview" | "latex";

export interface PdfWorkspaceState {
  activeDocumentId: string | null;
  activeVersion: number | null;
  viewMode: PdfWorkspaceViewMode;
  isPanelOpen: boolean;
  chatId: string | null;
  zoom: number;
  panelWidthPx: number;
}

const initialState: PdfWorkspaceState = {
  activeDocumentId: null,
  activeVersion: null,
  viewMode: "preview",
  isPanelOpen: false,
  chatId: null,
  zoom: 1,
  panelWidthPx: DEFAULT_SIDE_PANEL_WIDTH_PX,
};

const pdfWorkspaceSlice = createSlice({
  name: "pdfWorkspace",
  initialState,
  reducers: {
    openPdfDocument(
      state,
      action: PayloadAction<{
        documentId: string;
        version?: number | null;
        viewMode?: PdfWorkspaceViewMode;
        chatId?: string | null;
      }>,
    ) {
      const switchedDocument =
        state.activeDocumentId !== action.payload.documentId;
      state.isPanelOpen = true;
      state.activeDocumentId = action.payload.documentId;
      state.activeVersion = action.payload.version ?? null;
      state.viewMode =
        action.payload.viewMode ??
        (switchedDocument ? "preview" : state.viewMode);
      if (action.payload.chatId !== undefined) {
        state.chatId = action.payload.chatId;
      }
    },
    closePdfDocument(state) {
      state.isPanelOpen = false;
    },
    setActivePdfVersion(state, action: PayloadAction<number>) {
      state.activeVersion = action.payload;
    },
    setPdfViewMode(state, action: PayloadAction<PdfWorkspaceViewMode>) {
      state.viewMode = action.payload;
    },
    setPdfWorkspaceZoom(state, action: PayloadAction<number>) {
      state.zoom = Math.max(
        0.5,
        Math.min(2.0, Math.round(action.payload * 100) / 100),
      );
    },
    setPdfWorkspaceWidth(state, action: PayloadAction<number>) {
      state.panelWidthPx = clampSidePanelWidth(action.payload);
    },
    resetPdfWorkspace() {
      return { ...initialState };
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(
        (action) =>
          action.type === "workspaceUi/openCanvasArtifact" ||
          (action.type === "workspaceUi/setCanvasOpen" &&
            (action as PayloadAction<boolean>).payload === true),
        (state) => {
          state.isPanelOpen = false;
        },
      )
      .addMatcher(
        (action) => action.type === "workspaceUi/resetForNewChat",
        () => ({ ...initialState }),
      )
      .addMatcher(
        (action): action is PayloadAction<string | null> =>
          action.type === "workspaceUi/setActiveConversationId",
        (state, action) => {
          if (state.chatId && state.chatId !== action.payload) {
            state.isPanelOpen = false;
            state.activeDocumentId = null;
            state.activeVersion = null;
            state.chatId = null;
          }
        },
      );
  },
});

export const {
  closePdfDocument,
  openPdfDocument,
  resetPdfWorkspace,
  setActivePdfVersion,
  setPdfViewMode,
  setPdfWorkspaceWidth,
  setPdfWorkspaceZoom,
} = pdfWorkspaceSlice.actions;

export default pdfWorkspaceSlice.reducer;
