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
import { MODEL_PICKER_STYLES as s } from "@/css/composer.styles";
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
              className={s.searchChip}
              trailingIcon={<ChevronDown className={s.chevron} />}
            />
          ) : (
            <Button variant="ghost" disabled={isStreaming} className={s.trigger}>
              <span className={s.dot} />
              <span className={s.label}>{triggerLabel}</span>
              <ChevronDown className={s.chevron} />
            </Button>
          )
        }
      />

      <PickerMenuContent menuPlacement={menuPlacement} align="end">
        <DropdownMenuGroup>
          <div className={s.list}>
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
