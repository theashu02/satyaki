"use client";

import { memo } from "react";
import { Check, ChevronDown, Globe, Zap } from "lucide-react";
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
  "no-scrollbar w-58 max-w-[calc(100vw-1.5rem)] rounded-[20px] border border-gemini-border/65 bg-gemini-composer p-2 shadow-gemini-elevated ring-0";

function PickerOptionItem({
  label,
  meta,
  selected,
  onSelect,
}: {
  label: string;
  meta: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem
      onClick={onSelect}
      className="cursor-pointer items-center gap-2 rounded-xl p-2 text-gemini-text transition-colors duration-150 focus:bg-gemini-surface-hover focus:text-gemini-text motion-reduce:transition-none"
    >
      <span
        aria-hidden="true"
        className="flex size-5 shrink-0 items-center justify-center text-gemini-text"
      >
        {selected ? <Check className="size-4.5" strokeWidth={1.75} /> : null}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-normal leading-4.25 text-gemini-text">
          {label}
        </span>
        <span className="block truncate text-[12px] font-normal leading-4.25 text-gemini-text/55">
          {meta}
        </span>
      </span>
    </DropdownMenuItem>
  );
}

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
  const chatModelId = useAppSelector((state) => state.composer.chatModelId);
  const activeSearchMode = useAppSelector(
    (state) => state.composer.webSearchMode,
  );
  const { isImageMode, isWebSearchMode } = useComposerStatus({
    imageMode,
    webSearchMode: webSearchModeProp,
  });
  const isStreaming = useAppSelector(selectIsAnyStreaming);

  if (isImageMode) {
    return null;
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

            <div className="no-scrollbar max-h-84 overflow-y-auto">
              {PARALLEL_WEB_SEARCH_MODE_OPTIONS.map((option) => (
                <PickerOptionItem
                  key={option.id}
                  label={option.label}
                  meta={option.badge}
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
              className="size-1.5 shrink-0 rounded-full bg-gemini-text-subtle/70"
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
          <div className="no-scrollbar max-h-84 overflow-y-auto">
            {CHAT_MODEL_OPTIONS.map((model) => (
              <PickerOptionItem
                key={model.id}
                label={model.label}
                meta={model.provider}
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
