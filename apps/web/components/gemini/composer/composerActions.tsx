"use client";

import { memo } from "react";
import type { DictationPhase } from "@/hooks/speech/useSpeechDictation";
import {
  selectHasComposerAttachments,
  selectHasUploadingComposerAttachment,
} from "@/store";
import { useAppSelector } from "@/store/hooks";
import { COMPOSER_ACTIONS_STYLES as s } from "@/css/composer.styles";
import { ComposerSendAction } from "./composerSendAction";
import { DictationMicButton } from "./dictationMicButton";
import { ModelPickerMenu } from "./modelPickerMenu";

interface ComposerActionsProps {
  menuPlacement: "up" | "down";
  isWebSearchEnabled: boolean;
  dictationPhase: DictationPhase;
  hasDraft: boolean;
  isImageMode: boolean;
  isStreaming: boolean;
  onToggleDictation: () => void;
  onSend: () => void;
  onStop: () => void;
}

export const ComposerActions = memo(function ComposerActions({
  menuPlacement,
  isWebSearchEnabled,
  dictationPhase,
  hasDraft,
  isImageMode,
  isStreaming,
  onToggleDictation,
  onSend,
  onStop,
}: ComposerActionsProps) {
  const hasAttachments = useAppSelector(selectHasComposerAttachments);
  const hasUploadingAttachment = useAppSelector(
    selectHasUploadingComposerAttachment,
  );

  return (
    <div className={s.root}>
      <div className={s.modelPickerWrap}>
        <ModelPickerMenu
          menuPlacement={menuPlacement}
          imageMode={isImageMode}
          webSearchMode={isWebSearchEnabled}
        />
      </div>
      <DictationMicButton
        phase={dictationPhase}
        disabled={isStreaming}
        tooltipSide={menuPlacement === "up" ? "top" : "bottom"}
        onClick={onToggleDictation}
      />
      <ComposerSendAction
        hasDraft={hasDraft}
        isImageMode={isImageMode}
        hasAttachments={hasAttachments}
        hasUploadingAttachment={hasUploadingAttachment}
        isStreaming={isStreaming}
        onSend={onSend}
        onStop={onStop}
      />
    </div>
  );
});
