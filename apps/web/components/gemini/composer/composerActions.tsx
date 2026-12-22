"use client";

import { memo, type ComponentProps } from "react";
import type { DictationPhase } from "@/hooks/speech/useSpeechDictation";
import { ComposerSendAction } from "./composerSendAction";
import { DictationMicButton } from "./dictationMicButton";
import { ModelPickerMenu } from "./modelPickerMenu";

interface ComposerActionsProps extends ComponentProps<typeof ComposerSendAction> {
  menuPlacement: "up" | "down";
  isWebSearchEnabled: boolean;
  dictationPhase: DictationPhase;
  onToggleDictation: () => void;
}

export const ComposerActions = memo(function ComposerActions({
  menuPlacement,
  isWebSearchEnabled,
  dictationPhase,
  onToggleDictation,
  ...sendProps
}: ComposerActionsProps) {
  return (
    <div className="satyaki-composer-trailing flex shrink-0 items-center gap-1">
      <div className="hidden sm:block">
        <ModelPickerMenu
          menuPlacement={menuPlacement}
          imageMode={sendProps.isImageMode}
          webSearchMode={isWebSearchEnabled}
        />
      </div>
      <DictationMicButton
        phase={dictationPhase}
        disabled={sendProps.isStreaming}
        tooltipSide={menuPlacement === "up" ? "top" : "bottom"}
        onClick={onToggleDictation}
      />
      <ComposerSendAction {...sendProps} />
    </div>
  );
});
