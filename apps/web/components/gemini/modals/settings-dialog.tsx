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
import type { GeminiSettings } from "@/types/gemini";

export type SettingsTab = "instructions" | "apps" | "shortcuts";

interface SettingsDialogProps {
  activeTab: SettingsTab;
  settings: GeminiSettings;
  onChangeTab: (tab: SettingsTab) => void;
  onSaveInstructions: (text: string) => void;
  onToggleApp: (appId: string) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

const KEYBOARD_SHORTCUTS = [
  { keys: "Ctrl / Cmd + K", action: "Search chats" },
  { keys: "Ctrl / Cmd + Shift + O", action: "Start new chat" },
  { keys: "Ctrl / Cmd + Shift + M", action: "Cycle model" },
  { keys: "Enter", action: "Send prompt" },
  { keys: "Shift + Enter", action: "Insert new line" },
  { keys: "Escape", action: "Close open menus or panels" },
] as const;

export function SettingsDialog({
  activeTab,
  settings,
  onChangeTab,
  onSaveInstructions,
  onToggleApp,
  onClearHistory,
  onClose,
}: SettingsDialogProps) {
  const [draftInstructions, setDraftInstructions] = useState(
    settings.customInstructions,
  );

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-0 shadow-2xl ring-0 sm:max-w-lg">
        <DialogHeader className="border-b border-[var(--gemini-border)] px-5 py-4">
          <DialogTitle className="text-lg font-medium text-[var(--gemini-text)]">
            Settings
          </DialogTitle>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(val) => onChangeTab(val as SettingsTab)}
          className="gap-0"
        >
          <div className="border-b border-[var(--gemini-border)] px-5 py-2.5">
            <TabsList className="h-auto gap-1 bg-transparent p-0">
              <TabsTrigger
                value="instructions"
                className="rounded-full px-3.5 py-1.5 text-xs data-active:bg-[var(--gemini-surface-active)] data-active:text-[var(--gemini-surface-active-fg)] data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-[var(--gemini-surface-active)]"
              >
                Saved info
              </TabsTrigger>
              <TabsTrigger
                value="apps"
                className="rounded-full px-3.5 py-1.5 text-xs data-active:bg-[var(--gemini-surface-active)] data-active:text-[var(--gemini-surface-active-fg)] data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-[var(--gemini-surface-active)]"
              >
                Connected apps
              </TabsTrigger>
              <TabsTrigger
                value="shortcuts"
                className="rounded-full px-3.5 py-1.5 text-xs data-active:bg-[var(--gemini-surface-active)] data-active:text-[var(--gemini-surface-active-fg)] data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-[var(--gemini-surface-active)]"
              >
                Shortcuts
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="p-5">
            <TabsContent value="instructions" className="space-y-4">
              <p className="text-sm text-[var(--gemini-text-muted)]">
                Share preferences or context you want Gemini to remember across chats.
              </p>
              <Textarea
                rows={4}
                value={draftInstructions}
                onChange={(event) => setDraftInstructions(event.target.value)}
                placeholder="e.g., Prefer concise TypeScript examples with modular components."
                className="rounded-2xl border-[var(--gemini-border)] bg-[var(--gemini-bg)] p-3 text-sm text-[var(--gemini-text)] focus-visible:border-[var(--gemini-accent)] focus-visible:ring-0"
              />
              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    onClearHistory();
                    onClose();
                  }}
                  className="rounded-full px-3.5"
                >
                  <Trash2 className="size-3.5" />
                  <span>Clear all chats</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    onSaveInstructions(draftInstructions);
                    onClose();
                  }}
                  className="rounded-full bg-[var(--gemini-accent)] px-5 text-[var(--gemini-accent-fg)] hover:bg-[var(--gemini-accent)]/90"
                >
                  Save
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="apps" className="space-y-3">
              {settings.connectedApps.map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/60 p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--gemini-text)]">
                      {app.name}
                    </p>
                    <p className="text-xs text-[var(--gemini-text-muted)]">
                      {app.description}
                    </p>
                  </div>
                  <Switch
                    checked={app.enabled}
                    onCheckedChange={() => onToggleApp(app.id)}
                    aria-label={`Toggle ${app.name}`}
                  />
                </div>
              ))}
            </TabsContent>

            <TabsContent value="shortcuts" className="space-y-2.5 text-sm">
              {KEYBOARD_SHORTCUTS.map((row) => (
                <div
                  key={row.keys}
                  className="flex items-center justify-between rounded-2xl bg-[var(--gemini-surface)] px-4 py-2.5"
                >
                  <span className="text-[var(--gemini-text)]">{row.action}</span>
                  <kbd className="rounded-lg border border-[var(--gemini-border)] bg-[var(--gemini-bg)] px-2 py-0.5 font-mono text-xs text-[var(--gemini-text-muted)]">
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
