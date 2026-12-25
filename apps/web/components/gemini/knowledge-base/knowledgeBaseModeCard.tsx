"use client";

import { memo } from "react";
import { Check, GraduationCap, Lightbulb } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { KnowledgeBaseMode, KnowledgeBaseModeConfig } from "./constants";

export const MODE_ICONS = {
  organize: Lightbulb,
  study: GraduationCap,
} as const;

export interface KnowledgeBaseModeCardProps {
  mode: KnowledgeBaseModeConfig;
  selected: boolean;
  disabled?: boolean;
  onSelect: (modeId: KnowledgeBaseMode) => void;
}

export const KnowledgeBaseModeCard = memo(function KnowledgeBaseModeCard({
  mode,
  selected,
  disabled = false,
  onSelect,
}: KnowledgeBaseModeCardProps) {
  const Icon = MODE_ICONS[mode.id];

  return (
    <Button
      variant="ghost"
      disabled={disabled}
      aria-pressed={selected}
      onClick={() => onSelect(mode.id)}
      className={cn(
        "hover:text-gemini-text focus-visible:ring-gemini-accent relative flex h-34.5 shrink-0 cursor-pointer flex-col items-start justify-start gap-1 overflow-hidden rounded-[16px] border-0 p-3 text-left font-normal whitespace-normal transition-[background-color,border-color,width] duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] outline-none focus-visible:border-transparent focus-visible:ring-2 active:translate-y-0 disabled:cursor-default disabled:opacity-50 motion-reduce:transition-none",
        selected
          ? "bg-gemini-kb-card-selected hover:bg-gemini-kb-card-selected w-45 min-[960px]:w-48"
          : "bg-gemini-kb-card hover:bg-gemini-kb-card-hover w-32.5 min-[960px]:w-40",
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center transition-colors duration-200",
          selected ? "text-gemini-text" : "text-gemini-text-muted",
        )}
      >
        <Icon className="size-6!" strokeWidth={1.6} />
      </span>

      <span className="text-gemini-text block w-26.5 text-[17px] leading-6 font-normal min-[960px]:w-34">
        {mode.title}
      </span>

      <span
        className={cn(
          "text-gemini-kb-muted block w-39 text-[13px] leading-4.25 font-normal transition-opacity duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none min-[960px]:w-42",
          selected ? "opacity-100" : "opacity-0",
        )}
      >
        {mode.description}
      </span>

      <span
        className={cn(
          "bg-gemini-kb-surface text-gemini-text pointer-events-none absolute top-3 right-3 flex size-5 items-center justify-center rounded-full shadow-[0_0_10px_rgba(0,0,0,0.04)] transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none",
          selected ? "scale-100 opacity-100" : "scale-75 opacity-0",
        )}
      >
        <Check className="size-3.5!" strokeWidth={2.1} />
      </span>
    </Button>
  );
});
