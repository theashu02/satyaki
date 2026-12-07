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
import { Switch } from "@repo/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { Textarea } from "@repo/ui/textarea";
import {
  setCustomInstructions,
  toggleConnectedApp,
} from "@/store/conversationsSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectSettings } from "@/store/selectors";
import { clearAllHistoryThunk } from "@/store/workspaceThunks";
import { setSettingsTab } from "@/store/workspaceUiSlice";
import type { GeminiSettingsTab } from "@/types/gemini";

const KEYBOARD_SHORTCUTS = [
  { keys: "Ctrl / Cmd + K", action: "Search chats" },
  { keys: "Ctrl / Cmd + Shift + O", action: "Start new chat" },
  { keys: "Ctrl / Cmd + Shift + M", action: "Cycle model" },
  { keys: "Enter", action: "Send prompt" },
  { keys: "Shift + Enter", action: "Insert new line" },
  { keys: "Escape", action: "Close open menus or panels" },
] as const;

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
      <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-3xl border border-gemini-border bg-gemini-surface-elevated p-0 shadow-2xl ring-0 sm:max-w-lg">
        <DialogHeader className="border-b border-gemini-border px-5 py-4">
          <DialogTitle className="text-lg font-medium text-gemini-text">
            Settings
          </DialogTitle>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(val) =>
            dispatch(setSettingsTab(val as GeminiSettingsTab))
          }
          className="gap-0"
        >
          <div className="border-b border-gemini-border px-5 py-2.5">
            <TabsList className="h-auto gap-1 bg-transparent p-0">
              <TabsTrigger
                value="instructions"
                className="rounded-full px-3.5 py-1.5 text-xs data-active:border-transparent data-active:bg-gemini-surface-active data-active:text-gemini-surface-active-fg data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-gemini-surface-active"
              >
                Saved info
              </TabsTrigger>
              <TabsTrigger
                value="apps"
                className="rounded-full px-3.5 py-1.5 text-xs data-active:border-transparent data-active:bg-gemini-surface-active data-active:text-gemini-surface-active-fg data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-gemini-surface-active"
              >
                Connected apps
              </TabsTrigger>
              <TabsTrigger
                value="shortcuts"
                className="rounded-full px-3.5 py-1.5 text-xs data-active:border-transparent data-active:bg-gemini-surface-active data-active:text-gemini-surface-active-fg data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-gemini-surface-active"
              >
                Shortcuts
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="p-5">
            <TabsContent value="instructions" className="space-y-4">
              <p className="text-sm text-gemini-text-muted">
                Share preferences or context you want Gemini to remember across chats.
              </p>
              <Textarea
                rows={4}
                value={draftInstructions}
                onChange={(event) => setDraftInstructions(event.target.value)}
                placeholder="e.g., Prefer concise TypeScript examples with modular components."
                className="rounded-2xl border-gemini-border bg-gemini-bg p-3 text-sm text-gemini-text focus-visible:border-gemini-accent focus-visible:ring-0"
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

            <TabsContent value="apps" className="space-y-3">
              {settings.connectedApps.map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-gemini-border bg-gemini-surface/60 p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-gemini-text">
                      {app.name}
                    </p>
                    <p className="text-xs text-gemini-text-muted">
                      {app.description}
                    </p>
                  </div>
                  <Switch
                    checked={app.enabled}
                    onCheckedChange={() => dispatch(toggleConnectedApp(app.id))}
                    aria-label={`Toggle ${app.name}`}
                  />
                </div>
              ))}
            </TabsContent>

            <TabsContent value="shortcuts" className="space-y-2.5 text-sm">
              {KEYBOARD_SHORTCUTS.map((row) => (
                <div
                  key={row.keys}
                  className="flex items-center justify-between rounded-2xl bg-gemini-surface px-4 py-2.5"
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
