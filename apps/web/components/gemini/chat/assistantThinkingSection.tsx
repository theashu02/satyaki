"use client";

import { memo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { ASSISTANT_THINKING_STYLES as s } from "@/css/chat.styles";

export const AssistantThinkingSection = memo(function AssistantThinkingSection({
  summary,
  durationSec,
}: {
  summary: string;
  durationSec?: number;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={s.root}>
      <Button
        variant="ghost"
        size="xs"
        onClick={() => setExpanded((prev) => !prev)}
        className={s.trigger}
      >
        <span>
          {expanded ? "Hide thinking" : "Show thinking"}
          {durationSec ? ` · ${durationSec}s` : ""}
        </span>
        <ChevronDown className={cn(s.chevron, expanded && s.chevronOpen)} />
      </Button>

      {expanded ? <div className={s.panel}>{summary}</div> : null}
    </div>
  );
});
