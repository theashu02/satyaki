import { create } from "zustand";
import { DEFAULT_CHAT_MODEL_ID } from "@/lib/models";
import type { SatyakiComposerMode, SatyakiToolId } from "@/lib/tools";

export type SatyakiSettingsTab = "instructions" | "apps" | "shortcuts";

interface WorkspaceUiState {
  isTemporaryMode: boolean;
  isDesktopSidebarExpanded: boolean;
  isMobileSidebarOpen: boolean;
  isSearchOpen: boolean;
  settingsTab: SatyakiSettingsTab | null;
  isCanvasOpen: boolean;
  chatModelId: string;
  composerMode: SatyakiComposerMode;
  activeTool: SatyakiToolId | null;
  dismissedSuggestionIds: string[];

  toggleDesktopSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setSettingsTab: (tab: SatyakiSettingsTab | null) => void;
  toggleCanvasOpen: () => void;
  setChatModelId: (modelId: string) => void;
  setComposerMode: (mode: SatyakiComposerMode) => void;
  setActiveTool: (tool: SatyakiToolId | null) => void;
  dismissSuggestion: (id: string) => void;
  toggleTemporaryMode: () => void;
  resetWorkspaceUi: () => void;
}

const INITIAL_UI_STATE = {
  isTemporaryMode: false,
  isDesktopSidebarExpanded: false,
  isMobileSidebarOpen: false,
  isSearchOpen: false,
  settingsTab: null as SatyakiSettingsTab | null,
  isCanvasOpen: false,
  chatModelId: DEFAULT_CHAT_MODEL_ID,
  composerMode: "chat" as SatyakiComposerMode,
  activeTool: null as SatyakiToolId | null,
  dismissedSuggestionIds: [] as string[],
};

export const useWorkspaceStore = create<WorkspaceUiState>()((set) => ({
  ...INITIAL_UI_STATE,

  toggleDesktopSidebar: () =>
    set((state) => ({ isDesktopSidebarExpanded: !state.isDesktopSidebarExpanded })),

  setMobileSidebarOpen: (open) => set({ isMobileSidebarOpen: open }),

  setSearchOpen: (open) => set({ isSearchOpen: open }),

  setSettingsTab: (tab) => set({ settingsTab: tab }),

  toggleCanvasOpen: () => set((state) => ({ isCanvasOpen: !state.isCanvasOpen })),

  setChatModelId: (modelId) => set({ chatModelId: modelId }),

  setComposerMode: (mode) => set({ composerMode: mode }),

  setActiveTool: (tool) => set({ activeTool: tool }),

  dismissSuggestion: (id) =>
    set((state) =>
      state.dismissedSuggestionIds.includes(id)
        ? state
        : { dismissedSuggestionIds: [...state.dismissedSuggestionIds, id] },
    ),

  toggleTemporaryMode: () =>
    set((state) => ({
      isTemporaryMode: !state.isTemporaryMode,
      isCanvasOpen: false,
    })),

  resetWorkspaceUi: () => set(INITIAL_UI_STATE),
}));
