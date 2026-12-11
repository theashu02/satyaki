"use client";

import { memo } from "react";
import { Check, ChevronDown, Columns3, EyeOff, Globe, MessageSquare, Zap } from "lucide-react";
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
  ARENA_MODEL_OPTIONS,
  OPENROUTER_FREE_MODEL_ID,
  PARALLEL_WEB_SEARCH_MODE_OPTIONS,
  getArenaModelLabel,
  getNextArenaModelId,
  getWebSearchModeLabel,
} from "@/lib/arena/constants";
import {
  setResponseMode,
  setSelectedModel,
  setSingleModelId,
  toggleBlindMode,
} from "@/store/arenaConfigSlice";
import { setWebSearchMode } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  selectIsAnyStreaming,
  selectIsImageMode,
  selectIsWebSearchMode,
} from "@/store/selectors";

export const ModelPickerMenu = memo(function ModelPickerMenu({
  menuPlacement,
  imageMode,
  webSearchMode: webSearchModeProp,
}: {
  menuPlacement: "up" | "down";
  imageMode?: boolean;
  webSearchMode?: boolean;
}) {
  const dispatch = useAppDispatch();
  const responseMode = useAppSelector(
    (state) => state.arenaConfig.responseMode,
  );
  const singleModelId = useAppSelector(
    (state) => state.arenaConfig.singleModelId,
  );
  const selectedModels = useAppSelector(
    (state) => state.arenaConfig.selectedModels,
  );
  const blindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const activeSearchMode = useAppSelector(
    (state) => state.composer.webSearchMode,
  );
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const storeIsWebSearchMode = useAppSelector(selectIsWebSearchMode);
  const isImageMode = imageMode ?? storeIsImageMode;
  const isWebSearchMode = !isImageMode && (webSearchModeProp ?? storeIsWebSearchMode);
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
              aria-label="Single image model FLUX.1 schnell"
              className="h-9 max-w-44 gap-1.5 rounded-full px-3 text-xs font-medium text-gemini-text-muted opacity-80 sm:max-w-52"
            >
              <span className="truncate">FLUX.1 schnell</span>
            </Button>
          }
        />
        <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
          Create images runs single-model FLUX.1 generation (3-model mode
          disabled)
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
              className="h-9 max-w-48 gap-1.5 rounded-full border border-gemini-accent/30 bg-gemini-surface-active/60 px-3 text-xs font-medium text-gemini-text hover:bg-gemini-surface-hover disabled:opacity-55 sm:max-w-56"
            >
              <Zap className="size-3.5 shrink-0 text-gemini-accent" />
              <span className="truncate">{activeSearchLabel} · Free</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-80" />
            </Button>
          }
        />

        <DropdownMenuContent
          side={menuPlacement === "up" ? "top" : "bottom"}
          align="end"
          sideOffset={8}
          className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex items-center justify-between px-3 py-1.5 text-xs uppercase tracking-wider text-gemini-text-subtle">
              <span>Parallel Search Mode</span>
              <span className="inline-flex items-center gap-1 font-normal normal-case text-gemini-accent">
                <Globe className="size-3" />
                live web
              </span>
            </DropdownMenuLabel>
            {PARALLEL_WEB_SEARCH_MODE_OPTIONS.map((option) => {
              const selected = activeSearchMode === option.id;
              return (
                <DropdownMenuItem
                  key={option.id}
                  onClick={() => dispatch(setWebSearchMode(option.id))}
                  className={cn(
                    "justify-between gap-3 rounded-xl px-3 py-2 focus:bg-gemini-surface-hover",
                    selected && "bg-gemini-surface-hover",
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-gemini-text">
                        {option.label}
                      </span>
                      <Badge
                        variant="secondary"
                        className="h-4 rounded bg-gemini-surface px-1.5 text-[11px] font-medium text-gemini-text-muted"
                      >
                        {option.badge}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-gemini-text-subtle">
                      {option.description}
                    </p>
                  </div>
                  {selected ? (
                    <Check className="size-4 shrink-0 text-gemini-accent" />
                  ) : null}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>

          <DropdownMenuSeparator className="my-1 bg-gemini-border/70" />

          <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-gemini-text-subtle">
            <span>Summary model</span>
            <span className="font-mono text-gemini-text">
              {OPENROUTER_FREE_MODEL_ID}
            </span>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const isSingle = responseMode === "single";
  const singleMeta =
    ARENA_MODEL_OPTIONS.find((item) => item.id === singleModelId) ??
    ARENA_MODEL_OPTIONS[0];
  const triggerLabel = isSingle
    ? (singleMeta?.label ?? getArenaModelLabel(singleModelId))
    : blindMode
      ? "3 Models · Blind"
      : "3 Models";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isStreaming}
        render={
          <Button
            variant="ghost"
            disabled={isStreaming}
            aria-label={`Choose chat model, currently ${triggerLabel}`}
            className="h-9 max-w-44 gap-1 rounded-full px-3 text-xs font-medium text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text disabled:opacity-55 sm:max-w-52 sm:text-sm"
          >
            <span className="truncate">{triggerLabel}</span>
            <ChevronDown className="size-4 shrink-0 opacity-80" />
          </Button>
        }
      />

      <DropdownMenuContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="end"
        sideOffset={8}
        className="w-76 max-w-[calc(100vw-2rem)] rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1.5 text-xs uppercase tracking-wider text-gemini-text-subtle">
            Response mode
          </DropdownMenuLabel>
          <div className="grid grid-cols-2 gap-1 px-1.5 pb-1">
            <button
              type="button"
              onClick={() => dispatch(setResponseMode("single"))}
              className={cn(
                "flex h-8 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors",
                isSingle
                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
              )}
            >
              <MessageSquare className="size-3.5" />
              <span>Single</span>
            </button>
            <button
              type="button"
              onClick={() => dispatch(setResponseMode("arena"))}
              className={cn(
                "flex h-8 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors",
                !isSingle
                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
              )}
            >
              <Columns3 className="size-3.5" />
              <span>3 Models</span>
            </button>
          </div>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1 bg-gemini-border/70" />

        {isSingle ? (
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-3 py-1.5 text-xs uppercase tracking-wider text-gemini-text-subtle">
              Single mode model
            </DropdownMenuLabel>
            {ARENA_MODEL_OPTIONS.map((model) => {
              const selected = singleModelId === model.id;
              return (
                <DropdownMenuItem
                  key={model.id}
                  onClick={() => dispatch(setSingleModelId(model.id))}
                  className={cn(
                    "justify-between gap-3 rounded-xl px-3 py-2 focus:bg-gemini-surface-hover",
                    selected && "bg-gemini-surface-hover",
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-gemini-text">
                        {model.label}
                      </span>
                      <Badge
                        variant="secondary"
                        className="h-4 rounded bg-gemini-surface px-1.5 text-xs font-medium text-gemini-text-muted"
                      >
                        {model.provider}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-gemini-text-subtle">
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
        ) : (
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-3 py-1.5 text-xs uppercase tracking-wider text-gemini-text-subtle">
              Armed 3-model lineup
            </DropdownMenuLabel>
            {selectedModels.map((modelId, idx) => (
              <DropdownMenuItem
                key={`${idx}-${modelId}`}
                onClick={() => {
                  const nextModelId = getNextArenaModelId(modelId);
                  if (nextModelId && (idx === 0 || idx === 1 || idx === 2)) {
                    dispatch(
                      setSelectedModel({ index: idx, modelId: nextModelId }),
                    );
                  }
                }}
                className="justify-between gap-2 rounded-xl px-3 py-2 focus:bg-gemini-surface-hover"
              >
                <span className="truncate text-xs font-medium text-gemini-text">
                  Model {idx + 1}: {getArenaModelLabel(modelId)}
                </span>
                <span className="shrink-0 text-xs text-gemini-text-subtle">
                  Cycle
                </span>
              </DropdownMenuItem>
            ))}

            <DropdownMenuSeparator className="my-1 bg-gemini-border/70" />

            <DropdownMenuItem
              onClick={() => dispatch(toggleBlindMode())}
              className="justify-between gap-2 rounded-xl px-3 py-2 focus:bg-gemini-surface-hover"
            >
              <span className="inline-flex items-center gap-2 text-xs font-medium text-gemini-text">
                <EyeOff className="size-3.5 text-gemini-text-muted" />
                <span>Blind Mode</span>
              </span>
              <span className="text-xs font-medium text-gemini-accent">
                {blindMode ? "On" : "Off"}
              </span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
