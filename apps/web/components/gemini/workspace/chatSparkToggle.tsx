"use client";

import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import type { GeminiComposerMode } from "@/common";
import { CHAT_SPARK_TOGGLE_STYLES } from "@/css/workspace.styles";
import { setComposerMode } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const MODE_OPTIONS = [
  { value: "chat", label: "Chat" },
  { value: "task", label: "Task" },
] as const;

export function ChatSparkToggle() {
  const dispatch = useAppDispatch();
  const mode = useAppSelector((state) => state.composer.composerMode);

  return (
    <Tabs value={mode} onValueChange={(next) => dispatch(setComposerMode(next as GeminiComposerMode))}>
      <TabsList className={CHAT_SPARK_TOGGLE_STYLES.list}>
        {MODE_OPTIONS.map((opt) => (
          <TabsTrigger key={opt.value} value={opt.value} className={CHAT_SPARK_TOGGLE_STYLES.trigger}>
            {opt.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
