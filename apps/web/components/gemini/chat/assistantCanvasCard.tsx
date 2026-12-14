"use client";

import { memo } from "react";
import { Code2 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { GeminiCanvasArtifact } from "@/common/types";

export const AssistantCanvasCard = memo(function AssistantCanvasCard({
  artifact,
  isSelected,
  onOpen,
}: {
  artifact: GeminiCanvasArtifact;
  isSelected: boolean;
  onOpen: () => void;
}) {
  return (
    <div className="mt-3">
      <Button
        type="button"
        variant="outline"
        onClick={onOpen}
        className={cn(
          "h-auto w-full max-w-sm justify-between gap-3 rounded-2xl p-3.5 text-left font-normal",
          isSelected
            ? "border-gemini-accent bg-gemini-surface-active/40 hover:bg-gemini-surface-active/50"
            : "border-gemini-border bg-gemini-surface hover:bg-gemini-surface-hover",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent">
            <Code2 className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-gemini-text">
              {artifact.title}
            </p>
            <p className="text-xs text-gemini-text-subtle">
              Click to open in Canvas · {artifact.language}
            </p>
          </div>
        </div>
        <Badge
          variant="secondary"
          className="shrink-0 bg-gemini-surface-elevated px-3 py-1 text-xs font-medium text-gemini-text"
        >
          Open
        </Badge>
      </Button>
    </div>
  );
});
