"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { Textarea } from "@repo/ui/textarea";
import type { GeminiSettingsTab } from "@/common/types";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectSettings } from "@/store/selectors";
import { setCustomInstructions } from "@/store/slices/conversations";
import { setSettingsTab } from "@/store/slices/workspaceUiSlice";
import { clearAllHistoryThunk } from "@/store/thunks";
import { McpConnectorsPanel } from "./connectors/mcpConnectorsPanel";

const KEYBOARD_SHORTCUTS = [
  { keys: "Ctrl / Cmd + K", action: "Search chats" },
  { keys: "Ctrl / Cmd + Shift + O", action: "Start new chat" },
  { keys: "Ctrl / Cmd + Shift + M", action: "Cycle model" },
  { keys: "Enter", action: "Send prompt" },
  { keys: "Shift + Enter", action: "Insert new line" },
  { keys: "Escape", action: "Close open menus or panels" },
] as const;

const TAB_TRIGGER_CLASS =
  "rounded-full px-3.5 py-1.5 text-xs font-medium text-gemini-text-muted transition-colors duration-150 hover:text-gemini-text data-active:border-transparent data-active:bg-gemini-surface-active data-active:text-gemini-surface-active-fg data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-gemini-surface-active motion-reduce:transition-none";

function SettingsDialogContent({
  activeTab,
}: {
  activeTab: GeminiSettingsTab;
}) {
  const dispatch = useAppDispatch();
  const settings = useAppSelector(selectSettings);
  const [draftInstructions, setDraftInstructions] = useState(
    settings.customInstructions,
  );

  const handleClose = () => dispatch(setSettingsTab(null));

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose();
      }}
    >
      <DialogContent className="flex max-h-[82vh] max-w-xl flex-col gap-0 overflow-hidden rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated/95 p-0 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.5)] backdrop-blur-xl ring-1 ring-foreground/4 sm:max-w-xl">
        <DialogHeader className="px-5 pb-3 pt-4">
          <DialogTitle className="text-base font-medium text-gemini-text">
            Settings
          </DialogTitle>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(val) =>
            dispatch(setSettingsTab(val as GeminiSettingsTab))
          }
          className="flex min-h-0 flex-1 flex-col gap-0"
        >
          <div className="border-b border-gemini-border/70 px-5 pb-3">
            <TabsList className="h-auto gap-1 bg-transparent p-0">
              <TabsTrigger value="instructions" className={TAB_TRIGGER_CLASS}>
                Saved info
              </TabsTrigger>
              <TabsTrigger value="apps" className={TAB_TRIGGER_CLASS}>
                Connected apps
              </TabsTrigger>
              <TabsTrigger value="shortcuts" className={TAB_TRIGGER_CLASS}>
                Shortcuts
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-5">
            <TabsContent value="instructions" className="space-y-4">
              <p className="text-sm text-gemini-text-muted">
                Share preferences or context you want Satyaki to remember across
                chats.
              </p>
              <Textarea
                rows={4}
                value={draftInstructions}
                onChange={(event) => setDraftInstructions(event.target.value)}
                placeholder="e.g., Prefer concise TypeScript examples with modular components."
                className="rounded-lg border-gemini-border bg-gemini-bg p-3 text-sm text-gemini-text focus-visible:border-gemini-accent focus-visible:ring-0"
              />
              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    dispatch(clearAllHistoryThunk());
                    handleClose();
                  }}
                  className="rounded-full px-3.5"
                >
                  <Trash2 className="size-3.5" />
                  <span>Clear all chats</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    dispatch(setCustomInstructions(draftInstructions));
                    handleClose();
                  }}
                  className="rounded-full bg-gemini-accent px-5 text-gemini-accent-fg hover:bg-gemini-accent/90"
                >
                  Save
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="apps">
              <McpConnectorsPanel />
            </TabsContent>

            <TabsContent value="shortcuts" className="space-y-2 text-sm">
              {KEYBOARD_SHORTCUTS.map((row) => (
                <div
                  key={row.keys}
                  className="flex items-center justify-between rounded-2xl bg-gemini-surface/60 px-4 py-2.5"
                >
                  <span className="text-gemini-text">{row.action}</span>
                  <kbd className="rounded-lg border border-gemini-border bg-gemini-bg px-2 py-0.5 font-mono text-xs text-gemini-text-muted">
                    {row.keys}
                  </kbd>
                </div>
              ))}
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsDialog() {
  const activeTab = useAppSelector((state) => state.workspaceUi.settingsTab);
  if (!activeTab) return null;

  return <SettingsDialogContent key="settings-open" activeTab={activeTab} />;
}
