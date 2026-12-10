"use client";

import { BarChart3, Eye, EyeOff, Layers, LayoutGrid, Rows3 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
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
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Tabs
        value={lens}
        onValueChange={(next) => onLensChange(next as ArenaLensMode)}
      >
        <TabsList
          aria-label="Arena comparison view lens"
          className="h-auto rounded-full border border-gemini-border/80 bg-gemini-surface p-1"
        >
          {LENS_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <TabsTrigger
                key={option.id}
                value={option.id}
                className="h-auto rounded-full px-3 py-1 text-xs font-medium text-gemini-text-muted data-active:border-transparent data-active:bg-gemini-surface-active data-active:text-gemini-surface-active-fg data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-gemini-surface-active"
              >
                <Icon className="size-3.5" />
                <span>{option.label}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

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
          <Badge
            variant="outline"
            className={cn(
              "h-6 gap-1.5 px-2.5 text-xs font-medium",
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
          </Badge>
        )}
      </div>
    </div>
  );
}
