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
import { setSelectedModel } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

export function ModelPickerMenu({
  menuPlacement,
}: {
  menuPlacement: "up" | "down";
}) {
  const dispatch = useAppDispatch();
  const selectedModel = useAppSelector((state) => state.composer.selectedModel);
  const isStreaming = useAppSelector(
    (state) => state.arenaStream.isStreaming || state.composer.isStreaming,
  );

  const activeModelMeta =
    GEMINI_MODELS.find((model) => model.id === selectedModel) ??
    GEMINI_MODELS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isStreaming}
        render={
          <Button
            type="button"
            variant="ghost"
            disabled={isStreaming}
            aria-label={`Open mode picker, currently ${activeModelMeta?.label ?? "Neon"}`}
            className="h-9 gap-1 rounded-full px-3 text-[13.5px] font-medium text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text disabled:opacity-55"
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
        className="w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1.5 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
            Choose model
          </DropdownMenuLabel>
          {GEMINI_MODELS.map((model) => {
            const selected = selectedModel === model.id;
            return (
              <DropdownMenuItem
                key={model.id}
                onClick={() => dispatch(setSelectedModel(model.id))}
                className={cn(
                  "justify-between gap-3 rounded-xl px-3 py-2 focus:bg-gemini-surface-hover",
                  selected && "bg-gemini-surface-hover",
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-medium text-gemini-text">
                      {model.label}
                    </span>
                    {model.badge ? (
                      <Badge className="h-4 rounded bg-gemini-surface-active px-1.5 text-[10px] font-semibold text-gemini-surface-active-fg">
                        {model.badge}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-[11.5px] text-gemini-text-subtle">
                    {model.description}
                  </p>
                </div>
                {selected ? (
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
