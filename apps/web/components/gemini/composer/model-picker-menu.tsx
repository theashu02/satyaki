"use client";

import { Check, ChevronDown } from "lucide-react";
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
import { cn } from "@repo/ui/utils";
import { GEMINI_MODELS } from "@/lib/gemini/constants";
import type { GeminiModelId } from "@/types/gemini";

interface ModelPickerMenuProps {
  selectedModel: GeminiModelId;
  menuPlacement: "up" | "down";
  onSelectModel: (model: GeminiModelId) => void;
}

export function ModelPickerMenu({
  selectedModel,
  menuPlacement,
  onSelectModel,
}: ModelPickerMenuProps) {
  const activeModelMeta =
    GEMINI_MODELS.find((model) => model.id === selectedModel) ??
    GEMINI_MODELS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            aria-label={`Open mode picker, currently ${activeModelMeta?.label ?? "Neon"}`}
            className="h-9 gap-1 rounded-full px-3 text-[13.5px] font-medium text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            <span>{activeModelMeta?.label ?? "Neon"}</span>
            <ChevronDown className="size-4 opacity-80" />
          </Button>
        }
      />

      <DropdownMenuContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="end"
        sideOffset={8}
        className="w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-2xl ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1.5 text-[11px] uppercase tracking-wider text-[var(--gemini-text-subtle)]">
            Choose model
          </DropdownMenuLabel>
          {GEMINI_MODELS.map((model) => {
            const selected = selectedModel === model.id;
            return (
              <DropdownMenuItem
                key={model.id}
                onClick={() => onSelectModel(model.id)}
                className={cn(
                  "justify-between gap-3 rounded-xl px-3 py-2 focus:bg-[var(--gemini-surface-hover)]",
                  selected && "bg-[var(--gemini-surface-hover)]",
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-medium text-[var(--gemini-text)]">
                      {model.label}
                    </span>
                    {model.badge ? (
                      <Badge className="h-4 rounded bg-[var(--gemini-surface-active)] px-1.5 text-[10px] font-semibold text-[var(--gemini-surface-active-fg)]">
                        {model.badge}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-[11.5px] text-[var(--gemini-text-subtle)]">
                    {model.description}
                  </p>
                </div>
                {selected ? (
                  <Check className="size-4 shrink-0 text-[var(--gemini-accent)]" />
                ) : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
