"use client";

import { memo } from "react";
import { Code2 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { GeminiCanvasArtifact } from "@/common";
import { ASSISTANT_CANVAS_CARD_STYLES as s } from "@/css/chat.styles";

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
    <div className={s.root}>
      <Button
        variant="outline"
        onClick={onOpen}
        className={cn(s.buttonBase, isSelected ? s.buttonSelected : s.buttonIdle)}
      >
        <div className={s.lead}>
          <span className={s.iconWrap}>
            <Code2 className={s.icon} />
          </span>
          <div className={s.textWrap}>
            <p className={s.title}>{artifact.title}</p>
            <p className={s.subtitle}>
              Click to open in Canvas · {artifact.language}
            </p>
          </div>
        </div>
        <Badge variant="secondary" className={s.badge}>
          Open
        </Badge>
      </Button>
    </div>
  );
});
