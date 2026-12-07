"use client";

import { useState } from "react";
import { Check, ChevronDown, EyeOff, Scale, SlidersHorizontal } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Switch } from "@repo/ui/switch";
import { cn } from "@repo/ui/utils";
import {
  ARENA_MODEL_OPTIONS,
  getArenaModelLabel,
} from "@/lib/arena/constants";
import {
  setJudgeModel,
  setSelectedModel,
  toggleBlindMode,
} from "@/store/arenaConfigSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const SLOT_INDEXES = [0, 1, 2] as const;

function ModelSlotDropdown({
  label,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onSelect: (modelId: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            className="h-9 w-full justify-between gap-2 rounded-xl border border-gemini-border/80 bg-gemini-bg px-3 text-xs font-medium text-gemini-text hover:bg-gemini-surface-hover disabled:opacity-55"
          >
            <span className="truncate">
              <span className="mr-1.5 text-gemini-text-subtle">{label}:</span>
              {getArenaModelLabel(value)}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-gemini-text-subtle" />
          </Button>
        }
      />
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-72 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
            Choose {label}
          </DropdownMenuLabel>
          {ARENA_MODEL_OPTIONS.map((option) => {
            const active = option.id === value;
            return (
              <DropdownMenuItem
                key={option.id}
                onClick={() => onSelect(option.id)}
                className={cn(
                  "justify-between gap-3 rounded-xl px-3 py-2 focus:bg-gemini-surface-hover",
                  active && "bg-gemini-surface-hover",
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-gemini-text">
                      {option.label}
                    </span>
                    <Badge
                      variant="secondary"
                      className="h-4 rounded bg-gemini-surface px-1.5 text-[10px] text-gemini-text-muted"
                    >
                      {option.provider}
                    </Badge>
                  </div>
                  <p className="truncate text-[11px] text-gemini-text-subtle">
                    {option.description}
                  </p>
                </div>
                {active ? (
                  <Check className="size-4 shrink-0 text-gemini-accent" />
                ) : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ArenaControlsPopover() {
  const dispatch = useAppDispatch();
  const selectedModels = useAppSelector(
    (state) => state.arenaConfig.selectedModels,
  );
  const judgeModel = useAppSelector((state) => state.arenaConfig.judgeModel);
  const blindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const isStreaming = useAppSelector((state) => state.arenaStream.isStreaming);
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            aria-label="Compare models and Blind Judge settings"
            className={cn(
              "h-9 gap-1.5 rounded-full border px-3 text-xs font-medium",
              blindMode
                ? "border-gemini-accent/40 bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active"
                : "border-gemini-border/80 bg-gemini-surface text-gemini-text hover:bg-gemini-surface-hover",
            )}
          >
            <SlidersHorizontal className="size-3.5" />
            <span className="hidden sm:inline">3 Models</span>
            {blindMode ? (
              <Badge className="h-4 rounded-full bg-gemini-accent px-1.5 text-[10px] text-gemini-accent-fg">
                Blind
              </Badge>
            ) : null}
            <ChevronDown className="size-3.5 opacity-75" />
          </Button>
        }
      />

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-80 rounded-3xl border border-gemini-border bg-gemini-surface-elevated p-4 shadow-2xl ring-0"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gemini-text-subtle">
                Arena Comparison
              </p>
              <p className="text-[11px] text-gemini-text-muted">
                Stream 3 LLMs concurrently + blind Judge ranking
              </p>
            </div>
            {isStreaming ? (
              <Badge
                variant="secondary"
                className="bg-gemini-surface text-[10px] text-gemini-accent"
              >
                Locked while streaming
              </Badge>
            ) : null}
          </div>

          <div className="space-y-2">
            {SLOT_INDEXES.map((slotIndex) => (
              <ModelSlotDropdown
                key={slotIndex}
                label={`Model ${slotIndex + 1}`}
                value={selectedModels[slotIndex]}
                disabled={isStreaming}
                onSelect={(modelId) =>
                  dispatch(setSelectedModel({ index: slotIndex, modelId }))
                }
              />
            ))}
          </div>

          <div className="border-t border-gemini-border/70 pt-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-gemini-text-muted">
              <Scale className="size-3.5 text-gemini-accent" />
              <span>Judge Evaluator</span>
            </div>
            <ModelSlotDropdown
              label="Judge"
              value={judgeModel}
              disabled={isStreaming}
              onSelect={(modelId) => dispatch(setJudgeModel(modelId))}
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-gemini-border/70 bg-gemini-surface/70 px-3 py-2.5">
            <span className="flex items-center gap-2 text-xs font-medium text-gemini-text">
              <EyeOff className="size-3.5 text-gemini-text-muted" />
              <span>Blind Mode (hide model names)</span>
            </span>
            <Switch
              checked={blindMode}
              onCheckedChange={() => dispatch(toggleBlindMode())}
              aria-label="Toggle Blind Mode"
            />
          </label>
        </div>
      </PopoverContent>
    </Popover>
  );
}
