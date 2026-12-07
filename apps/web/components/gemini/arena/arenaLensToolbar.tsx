"use client";

import type { KeyboardEvent } from "react";
import { BarChart3, Eye, EyeOff, Layers, LayoutGrid, Rows3 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { ArenaLensMode } from "./arenaTypes";

interface LensOption {
  id: ArenaLensMode;
  label: string;
  icon: typeof LayoutGrid;
}

const LENS_OPTIONS: readonly LensOption[] = [
  { id: "stage", label: "Stage", icon: LayoutGrid },
  { id: "deck", label: "Deck", icon: Layers },
  { id: "scorecard", label: "Scorecard", icon: BarChart3 },
] as const;

interface ArenaLensToolbarProps {
  lens: ArenaLensMode;
  onLensChange: (lens: ArenaLensMode) => void;
  blindMode: boolean;
  judgeDone: boolean;
  mobileStackMode: boolean;
  onToggleMobileStackMode: () => void;
}

export function ArenaLensToolbar({
  lens,
  onLensChange,
  blindMode,
  judgeDone,
  mobileStackMode,
  onToggleMobileStackMode,
}: ArenaLensToolbarProps) {
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
      return;
    }
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (index + delta + LENS_OPTIONS.length) % LENS_OPTIONS.length;
    const nextLens = LENS_OPTIONS[nextIndex]?.id;
    if (nextLens) {
      onLensChange(nextLens);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div
        role="tablist"
        aria-label="Arena comparison view lens"
        className="inline-flex items-center gap-1 rounded-full border border-gemini-border/80 bg-gemini-surface p-1"
      >
        {LENS_OPTIONS.map((option, index) => {
          const Icon = option.icon;
          const active = lens === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onLensChange(option.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                active
                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
              )}
            >
              <Icon className="size-3.5" />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {lens === "stage" && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onToggleMobileStackMode}
            className="inline-flex items-center gap-1 rounded-full border-gemini-border text-xs text-gemini-text-muted md:hidden"
          >
            <Rows3 className="size-3" />
            <span>{mobileStackMode ? "Focus tabs" : "Stack all"}</span>
          </Button>
        )}

        {blindMode && (
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
              judgeDone
                ? "border-gemini-brand-purple/40 bg-gemini-brand-purple/12 text-gemini-brand-purple"
                : "border-gemini-border bg-gemini-surface text-gemini-text-muted",
            )}
          >
            {judgeDone ? (
              <>
                <Eye className="size-3.5" />
                <span>Blind Reveal</span>
              </>
            ) : (
              <>
                <EyeOff className="size-3.5" />
                <span>Blind Sealed</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
