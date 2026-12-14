"use client";

import { memo } from "react";
import { Check, ChevronDown, Globe, Sparkles, Zap } from "lucide-react";
import { Badge } from "@repo/ui/badge";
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
} from "@/common/config/models";
import { useComposerStatus } from "@/hooks/workspace/useComposerStatus";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectIsAnyStreaming } from "@/store/selectors";
import { setChatModelId, setWebSearchMode } from "@/store/slices/composerSlice";

const MENU_SURFACE_CLASS =
  "no-scrollbar w-84 max-w-[calc(100vw-1.5rem)] rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated/95 p-2 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.45)] backdrop-blur-xl ring-1 ring-foreground/[0.04]";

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
            <DropdownMenuLabel className="flex items-center justify-between px-2.5 pb-2 pt-1 text-[11px] font-medium uppercase tracking-wider text-gemini-text-subtle">
              <span>Parallel Search Mode</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-gemini-accent/12 px-2 py-0.5 text-[10.5px] font-medium normal-case tracking-normal text-gemini-accent">
                <Globe className="size-3" />
                live web
              </span>
            </DropdownMenuLabel>

            <div className="no-scrollbar max-h-72 space-y-1 overflow-y-auto">
              {PARALLEL_WEB_SEARCH_MODE_OPTIONS.map((option) => {
                const selected = activeSearchMode === option.id;
                return (
                  <DropdownMenuItem
                    key={option.id}
                    onClick={() => dispatch(setWebSearchMode(option.id))}
                    className={cn(
                      "cursor-pointer justify-between gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-150 focus:bg-gemini-surface-hover/90 motion-reduce:transition-none",
                      selected &&
                        "bg-gemini-surface-active/60 ring-1 ring-inset ring-gemini-accent/30",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13.5px] font-medium text-gemini-text">
                          {option.label}
                        </span>
                        <Badge
                          variant="secondary"
                          className="h-4.5 rounded-full border border-gemini-border/60 bg-gemini-bg/75 px-2 text-[10px] font-medium text-gemini-text-muted"
                        >
                          {option.badge}
                        </Badge>
                      </div>
                      <p className="mt-0.5 truncate text-[11.5px] text-gemini-text-subtle">
                        {option.description}
                      </p>
                    </div>
                    {selected ? (
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-gemini-accent/18 text-gemini-accent">
                        <Check className="size-3" />
                      </span>
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
            </div>
          </DropdownMenuGroup>

          <DropdownMenuSeparator className="my-2 bg-gemini-border/60" />

          <div className="flex items-center justify-between rounded-2xl bg-gemini-bg/60 px-3 py-2 text-[11px] text-gemini-text-subtle">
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
          <DropdownMenuLabel className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-wider text-gemini-text-subtle">
            Select model
          </DropdownMenuLabel>

          <div className="no-scrollbar max-h-72 space-y-1 overflow-y-auto">
            {CHAT_MODEL_OPTIONS.map((model) => {
              const selected = chatModelId === model.id;
              return (
                <DropdownMenuItem
                  key={model.id}
                  onClick={() => dispatch(setChatModelId(model.id))}
                  className={cn(
                    "cursor-pointer justify-between gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-150 focus:bg-gemini-surface-hover/90 motion-reduce:transition-none",
                    selected &&
                      "bg-gemini-surface-active/60 ring-1 ring-inset ring-gemini-accent/30",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-medium text-gemini-text">
                        {model.label}
                      </span>
                      <Badge
                        variant="secondary"
                        className="h-4.5 rounded-full border border-gemini-border/60 bg-gemini-bg/75 px-2 text-[10px] font-medium text-gemini-text-muted"
                      >
                        {model.provider}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[11.5px] text-gemini-text-subtle">
                      {model.description}
                    </p>
                  </div>
                  {selected ? (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-gemini-accent/18 text-gemini-accent">
                      <Check className="size-3" />
                    </span>
                  ) : null}
                </DropdownMenuItem>
              );
            })}
          </div>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
