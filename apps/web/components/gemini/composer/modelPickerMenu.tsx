"use client";

import { memo } from "react";
import { Check, ChevronDown, Globe, Sparkles, Zap } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import {
  CHAT_MODEL_OPTIONS,
  OPENROUTER_FREE_MODEL_ID,
  PARALLEL_WEB_SEARCH_MODE_OPTIONS,
  getChatModelLabel,
  getWebSearchModeLabel,
} from "@/common";
import { useComposerStatus } from "@/hooks";
import {
  selectIsAnyStreaming,
  setChatModelId,
  setWebSearchMode,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const MENU_SURFACE_CLASS =
  "no-scrollbar w-68 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-gemini-border/75 bg-gemini-surface-elevated/95 p-1.5 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.22)] backdrop-blur-xl ring-0 dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.55)]";

function PickerOptionItem({
  label,
  meta,
  description,
  selected,
  onSelect,
}: {
  label: string;
  meta: string;
  description: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem
      onClick={onSelect}
      className={cn(
        "cursor-pointer justify-between gap-2.5 rounded-xl px-2.5 py-2 text-gemini-text transition-colors duration-150 focus:bg-gemini-surface-hover focus:text-gemini-text motion-reduce:transition-none",
        selected &&
          "bg-gemini-surface-active/45 focus:bg-gemini-surface-active/60",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className="truncate text-[13px] font-medium leading-snug text-gemini-text">
            {label}
          </span>
          <span className="shrink-0 text-[11px] font-normal text-gemini-text-subtle/85">
            · {meta}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[11.5px] leading-snug text-gemini-text-subtle">
          {description}
        </p>
      </div>
      <span className="flex size-4 shrink-0 items-center justify-center text-gemini-accent">
        {selected ? <Check className="size-3.5" strokeWidth={2.25} /> : null}
      </span>
    </DropdownMenuItem>
  );
}

export const ModelPickerMenu = memo(function ModelPickerMenu({
  menuPlacement,
  imageMode,
  webSearchMode: webSearchModeProp,
  connectorsActive: connectorsActiveProp,
}: {
  menuPlacement: "up" | "down";
  imageMode?: boolean;
  webSearchMode?: boolean;
  connectorsActive?: boolean;
}) {
  const dispatch = useAppDispatch();
  const chatModelId = useAppSelector((state) => state.composer.chatModelId);
  const activeSearchMode = useAppSelector(
    (state) => state.composer.webSearchMode,
  );
  const { hasActiveConnectors, isImageMode, isWebSearchMode } =
    useComposerStatus({
      imageMode,
      webSearchMode: webSearchModeProp,
      connectorsActive: connectorsActiveProp,
    });
  const isStreaming = useAppSelector(selectIsAnyStreaming);

  if (isImageMode) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              disabled
              aria-label="Image model FLUX.1 schnell"
              className="h-9 max-w-44 gap-1.5 rounded-full px-3 text-xs font-medium text-gemini-text-muted opacity-80 sm:max-w-52"
            >
              <Sparkles className="size-3.5 shrink-0 text-gemini-accent" />
              <span className="truncate">FLUX.1 schnell</span>
            </Button>
          }
        />
        <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
          Create images uses FLUX.1 schnell
        </TooltipContent>
      </Tooltip>
    );
  }

  if (isWebSearchMode) {
    const activeSearchLabel = getWebSearchModeLabel(activeSearchMode);
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={isStreaming}
          render={
            <Button
              variant="ghost"
              disabled={isStreaming}
              aria-label={`Choose web search mode, currently ${activeSearchLabel}`}
              className="h-9 max-w-48 gap-1.5 rounded-full border border-gemini-accent/35 bg-gemini-surface-active/65 px-3 text-xs font-medium text-gemini-text transition-[background-color,border-color] duration-150 hover:bg-gemini-surface-active disabled:opacity-55 motion-reduce:transition-none sm:max-w-56"
            >
              <Zap className="size-3.5 shrink-0 text-gemini-accent" />
              <span className="truncate">{activeSearchLabel} · Free</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-75" />
            </Button>
          }
        />

        <DropdownMenuContent
          side={menuPlacement === "up" ? "top" : "bottom"}
          align="end"
          sideOffset={8}
          className={MENU_SURFACE_CLASS}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex items-center justify-between px-2.5 pb-1.5 pt-1 text-[11px] font-medium text-gemini-text-subtle">
              <span>Parallel Search Mode</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-gemini-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-gemini-accent">
                <Globe className="size-2.5" />
                live web
              </span>
            </DropdownMenuLabel>

            <div className="no-scrollbar max-h-72 space-y-0.5 overflow-y-auto">
              {PARALLEL_WEB_SEARCH_MODE_OPTIONS.map((option) => (
                <PickerOptionItem
                  key={option.id}
                  label={option.label}
                  meta={option.badge}
                  description={option.description}
                  selected={activeSearchMode === option.id}
                  onSelect={() => dispatch(setWebSearchMode(option.id))}
                />
              ))}
            </div>
          </DropdownMenuGroup>

          <DropdownMenuSeparator className="my-1.5 bg-gemini-border/55" />

          <div className="flex items-center justify-between rounded-xl bg-gemini-surface/65 px-2.5 py-1.5 text-[11px] text-gemini-text-subtle">
            <span>Summary model</span>
            <span className="font-mono text-gemini-text">
              {OPENROUTER_FREE_MODEL_ID}
            </span>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const activeMeta =
    CHAT_MODEL_OPTIONS.find((item) => item.id === chatModelId) ??
    CHAT_MODEL_OPTIONS[0];
  const triggerLabel = activeMeta?.label ?? getChatModelLabel(chatModelId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isStreaming}
        render={
          <Button
            variant="ghost"
            disabled={isStreaming}
            aria-label={`Choose chat model, currently ${triggerLabel}`}
            className="h-9 max-w-44 gap-1.5 rounded-full border border-transparent px-3 text-xs font-medium text-gemini-text-muted transition-[background-color,border-color,color] duration-150 hover:border-gemini-border/60 hover:bg-gemini-surface-hover hover:text-gemini-text disabled:opacity-55 motion-reduce:transition-none sm:max-w-56 sm:text-[13.5px]"
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                hasActiveConnectors
                  ? "bg-gemini-accent"
                  : "bg-gemini-text-subtle/70",
              )}
            />
            <span className="truncate">{triggerLabel}</span>
            <ChevronDown className="size-3.5 shrink-0 opacity-75" />
          </Button>
        }
      />

      <DropdownMenuContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="end"
        sideOffset={8}
        className={MENU_SURFACE_CLASS}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium text-gemini-text-subtle">
            Select model
          </DropdownMenuLabel>

          <div className="no-scrollbar max-h-72 space-y-0.5 overflow-y-auto">
            {CHAT_MODEL_OPTIONS.map((model) => (
              <PickerOptionItem
                key={model.id}
                label={model.label}
                meta={model.provider}
                description={model.description}
                selected={chatModelId === model.id}
                onSelect={() => dispatch(setChatModelId(model.id))}
              />
            ))}
          </div>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
