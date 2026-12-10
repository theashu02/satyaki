"use client";

import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { setComposerMode } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import type { GeminiComposerMode } from "@/types/gemini";

export function ChatSparkToggle() {
  const dispatch = useAppDispatch();
  const mode = useAppSelector((state) => state.composer.composerMode);

  return (
    <Tabs
      value={mode}
      onValueChange={(next) =>
        dispatch(setComposerMode(next as GeminiComposerMode))
      }
    >
      <TabsList
        aria-label="Workspace mode"
        className="h-9 rounded-full border border-gemini-border/60 bg-gemini-surface/75 p-0.5 shadow-xs backdrop-blur-sm"
      >
        <TabsTrigger
          value="chat"
          className="h-8 min-w-18 rounded-full px-4 text-[13px] font-medium text-gemini-text-muted data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
        >
          Chat
        </TabsTrigger>
        <TabsTrigger
          value="task"
          className="h-8 min-w-18 rounded-full px-4 text-[13px] font-medium text-gemini-text-muted data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
        >
          Task
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
