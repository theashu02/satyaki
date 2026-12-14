"use client";

import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import type { GeminiComposerMode } from "@/common/types";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setComposerMode } from "@/store/slices/composerSlice";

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
        className="h-9 gap-1 rounded-full bg-transparent p-0"
      >
        <TabsTrigger
          value="chat"
          className="h-9 min-w-14 rounded-full border-0 px-3.5 text-[13.5px] font-normal text-gemini-text-muted transition-colors duration-200 hover:text-gemini-text data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-none dark:data-active:bg-[#333537]"
        >
          Chat
        </TabsTrigger>
        <TabsTrigger
          value="task"
          className="h-9 min-w-14 rounded-full border-0 px-3.5 text-[13.5px] font-normal text-gemini-text-muted transition-colors duration-200 hover:text-gemini-text data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-none dark:data-active:bg-[#333537]"
        >
          Task
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
