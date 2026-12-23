"use client";

import { memo } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import {
  CHAT_MODEL_OPTIONS,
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
import { ComposerToolChip } from "./composerToolChip";
import { PickerMenuContent, PickerOptionItem } from "./pickerOptionItem";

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

  const activeMeta =
    CHAT_MODEL_OPTIONS.find((item) => item.id === chatModelId) ??
    CHAT_MODEL_OPTIONS[0];
  const triggerLabel = isWebSearchMode
    ? getWebSearchModeLabel(activeSearchMode)
    : (activeMeta?.label ?? getChatModelLabel(chatModelId));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isStreaming}
        render={
          isWebSearchMode ? (
            <ComposerToolChip
              label={triggerLabel}
              disabled={isStreaming}
              className="max-w-48 sm:max-w-56"
              trailingIcon={
                <ChevronDown className="size-3.5 shrink-0 opacity-75" />
              }
            />
          ) : (
            <Button
              variant="ghost"
              disabled={isStreaming}
              className="h-9 max-w-44 gap-1.5 rounded-full border border-transparent px-3 text-xs font-medium text-gemini-text-muted transition-[background-color,border-color,color] duration-150 hover:border-gemini-border/60 hover:bg-gemini-surface-hover hover:text-gemini-text disabled:opacity-55 motion-reduce:transition-none sm:max-w-56 sm:text-[13.5px]"
            >
              <span className="size-1.5 shrink-0 rounded-full bg-gemini-text-subtle/70" />
              <span className="truncate">{triggerLabel}</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-75" />
            </Button>
          )
        }
      />

      <PickerMenuContent menuPlacement={menuPlacement} align="end">
        <DropdownMenuGroup>
          <div className="no-scrollbar max-h-84 overflow-y-auto">
            {isWebSearchMode
              ? PARALLEL_WEB_SEARCH_MODE_OPTIONS.map((option) => (
                  <PickerOptionItem
                    key={option.id}
                    label={option.label}
                    meta={option.badge}
                    selected={activeSearchMode === option.id}
                    onSelect={() => dispatch(setWebSearchMode(option.id))}
                  />
                ))
              : CHAT_MODEL_OPTIONS.map((model) => (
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
      </PickerMenuContent>
    </DropdownMenu>
  );
});
