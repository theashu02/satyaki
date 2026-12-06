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
        className="h-10 rounded-full border border-gemini-border/80 bg-gemini-surface/80 p-1 backdrop-blur-sm"
      >
        <TabsTrigger
          value="chat"
          className="min-w-19 rounded-full px-4 text-[13.5px] font-medium text-gemini-text-muted data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
        >
          Chat
        </TabsTrigger>
        <TabsTrigger
          value="task"
          className="min-w-19 rounded-full px-4 text-[13.5px] font-medium text-gemini-text-muted data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
        >
          Task
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
