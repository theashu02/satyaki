import { create } from "zustand";
import { DEFAULT_CHAT_MODEL_ID } from "@/lib/models";

export type SatyakiSettingsTab = "instructions" | "apps" | "shortcuts";

interface WorkspaceUiState {
  isTemporaryMode: boolean;
  isDesktopSidebarExpanded: boolean;
  isMobileSidebarOpen: boolean;
  isSearchOpen: boolean;
  settingsTab: SatyakiSettingsTab | null;
  isCanvasOpen: boolean;
  chatModelId: string;

  toggleDesktopSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setSettingsTab: (tab: SatyakiSettingsTab | null) => void;
  toggleCanvasOpen: () => void;
  setChatModelId: (modelId: string) => void;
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

  toggleTemporaryMode: () =>
    set((state) => ({
      isTemporaryMode: !state.isTemporaryMode,
      isCanvasOpen: false,
    })),

  resetWorkspaceUi: () => set(INITIAL_UI_STATE),
}));
