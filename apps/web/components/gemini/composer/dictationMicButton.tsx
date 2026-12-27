"use client";

import { memo } from "react";
import { Mic, Square } from "lucide-react";
import { cn } from "@repo/ui/utils";
import type { DictationPhase } from "@/hooks/speech";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import { DICTATION_MIC_STYLES as s } from "@/css/composer.styles";

export interface DictationMicButtonProps {
  phase: DictationPhase;
  disabled?: boolean;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  onClick: () => void;
  className?: string;
}

export const DictationMicButton = memo(function DictationMicButton({
  phase,
  disabled = false,
  tooltipSide = "top",
  onClick,
  className,
}: DictationMicButtonProps) {
  const isStarting = phase === "starting";
  const isListening = phase === "listening";

  const tooltip = isListening
    ? "Stop dictation (^⇧D)"
    : isStarting
      ? "Starting dictation..."
      : "Dictate (^⇧D)";

  return (
    <div
      data-dictation-phase={phase}
      className={cn(s.wrapper, className)}
    >
      <span aria-hidden="true" className={s.halo} />

      <TooltipIconButton
        tooltip={tooltip}
        tooltipSide={tooltipSide}
        size="icon"
        disabled={disabled}
        onClick={onClick}
        aria-label={isStarting ? "Starting voice dictation" : tooltip}
        aria-pressed={isListening}
        aria-busy={isStarting || undefined}
        className={cn(
          s.btnBase,
          isListening ? s.btnListening : isStarting ? s.btnStarting : s.btnIdle,
        )}
      >
        <span className={s.iconWrap}>
          <Mic className={cn(s.micIcon, isListening ? s.micHidden : s.micVisible)} />
          <Square className={cn(s.stopIcon, isListening ? s.micVisible : s.micHidden)} />
        </span>
      </TooltipIconButton>
    </div>
  );
});
