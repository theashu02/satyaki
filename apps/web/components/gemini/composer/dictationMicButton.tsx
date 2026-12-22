"use client";

import { memo } from "react";
import { Mic, Square } from "lucide-react";
import { cn } from "@repo/ui/utils";
import type { DictationPhase } from "@/hooks/speech";
import { TooltipIconButton } from "../shared/tooltipIconButton";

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
      className={cn(
        "gemini-mic-wrapper relative inline-flex size-9 shrink-0 items-center justify-center",
        className,
      )}
    >
      <span aria-hidden="true" className="gemini-mic-halo-base" />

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
          "gemini-mic-btn relative z-1 size-9 shrink-0 rounded-full transition-colors duration-200",
          isListening
            ? "text-(--gemini-dictation-on-container) hover:bg-transparent hover:text-(--gemini-dictation-on-container)"
            : isStarting
              ? "text-gemini-text hover:bg-transparent"
              : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
        )}
      >
        <span className="relative inline-flex size-5 items-center justify-center">
          <Mic
            className={cn(
              "gemini-mic-icon-glyph size-4.75 transition-[opacity,transform] duration-200 ease-out",
              isListening ? "scale-50 opacity-0" : "scale-100 opacity-100",
            )}
          />
          <Square
            className={cn(
              "gemini-mic-stop-glyph absolute size-3 fill-current stroke-[2.25] transition-[opacity,transform] duration-200 ease-out",
              isListening ? "scale-100 opacity-100" : "scale-50 opacity-0",
            )}
          />
        </span>
      </TooltipIconButton>
    </div>
  );
});
