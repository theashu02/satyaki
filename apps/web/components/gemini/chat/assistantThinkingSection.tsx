"use client";

import { memo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";

export const AssistantThinkingSection = memo(function AssistantThinkingSection({
  summary,
  durationSec,
}: {
  summary: string;
  durationSec?: number;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mb-3">
      <Button
        variant="ghost"
        size="xs"
        onClick={() => setExpanded((prev) => !prev)}
        className="h-auto px-0 py-1 text-xs font-medium text-gemini-text-muted hover:bg-transparent hover:text-gemini-text"
      >
        <span>
          {expanded ? "Hide thinking" : "Show thinking"}
          {durationSec ? ` · ${durationSec}s` : ""}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 transition-transform",
            expanded && "rotate-180",
          )}
        />
      </Button>

      {expanded ? (
        <div className="mt-1.5 rounded-2xl border border-gemini-border bg-gemini-surface/70 px-4 py-3 text-[13px] leading-relaxed text-gemini-text-muted">
          {summary}
        </div>
      ) : null}
    </div>
  );
});
