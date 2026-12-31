"use client";

import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { CHAT_SPARK_TOGGLE_STYLES } from "@/css/workspace.styles";
import type { SatyakiComposerMode } from "@/lib/tools";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";

const MODE_OPTIONS = [
  { value: "chat", label: "Chat" },
  { value: "task", label: "Task" },
] as const;

export function ChatSparkToggle({ className }: { className?: string }) {
  const composerMode = useWorkspaceStore((state) => state.composerMode);
  const setComposerMode = useWorkspaceStore((state) => state.setComposerMode);

  return (
    <Tabs
      value={composerMode}
      onValueChange={(next) => setComposerMode(next as SatyakiComposerMode)}
      className={className}
    >
      <TabsList className={CHAT_SPARK_TOGGLE_STYLES.list}>
        {MODE_OPTIONS.map((opt) => (
          <TabsTrigger
            key={opt.value}
            value={opt.value}
            className={CHAT_SPARK_TOGGLE_STYLES.trigger}
          >
            {opt.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
