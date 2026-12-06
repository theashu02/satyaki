"use client";

import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import type { GeminiComposerMode } from "@/types/gemini";

interface ChatSparkToggleProps {
  mode: GeminiComposerMode;
  onChange: (mode: GeminiComposerMode) => void;
}

export function ChatSparkToggle({ mode, onChange }: ChatSparkToggleProps) {
  return (
    <Tabs
      value={mode}
      onValueChange={(next) => onChange(next as GeminiComposerMode)}
    >
      <TabsList
        aria-label="Workspace mode"
        className="h-10 rounded-full border border-[var(--gemini-border)]/80 bg-[var(--gemini-surface)]/80 p-1 backdrop-blur-sm"
      >
        <TabsTrigger
          value="chat"
          className="min-w-[76px] rounded-full px-4 text-[13.5px] font-medium text-[var(--gemini-text-muted)] data-active:bg-[var(--gemini-surface-elevated)] data-active:text-[var(--gemini-text)] data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-[var(--gemini-surface-elevated)]"
        >
          Chat
        </TabsTrigger>
        <TabsTrigger
          value="task"
          className="min-w-[76px] rounded-full px-4 text-[13.5px] font-medium text-[var(--gemini-text-muted)] data-active:bg-[var(--gemini-surface-elevated)] data-active:text-[var(--gemini-text)] data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-[var(--gemini-surface-elevated)]"
        >
          Task
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
