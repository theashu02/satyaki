"use client";

import { memo, type ComponentProps } from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import type { SpeechLevelListener } from "@/hooks/speech/dictationAudioLevel";
import { COMPOSER_DICTATION_INPUT_STYLES as s } from "@/css/composer.styles";
import { ComposerTextInput } from "./composerTextInput";

const ButterflyWaveCanvas = dynamic(
  () => import("./butterflyWaveCanvas").then((mod) => mod.ButterflyWaveCanvas),
  {
    ssr: false,
    loading: () => (
      <div className={s.waveSkeletonWrap}>
        <Skeleton className={s.waveSkeleton} />
      </div>
    ),
  },
);

interface ComposerDictationInputProps extends ComponentProps<typeof ComposerTextInput> {
  isListening: boolean;
  subscribeSpeechLevel: (listener: SpeechLevelListener) => () => void;
}

export const ComposerDictationInput = memo(function ComposerDictationInput({
  isListening,
  subscribeSpeechLevel,
  ...inputProps
}: ComposerDictationInputProps) {
  // Keep the input mounted so local drafts, mentions and height survive dictation.
  return (
    <div className={s.root}>
      <div
        inert={isListening}
        className={cn(s.inputWrap, isListening ? s.inputHidden : s.inputVisible)}
      >
        <ComposerTextInput {...inputProps} />
      </div>
      {isListening ? (
        <div className={s.waveOverlay}>
          <ButterflyWaveCanvas subscribeSpeechLevel={subscribeSpeechLevel} horizontalInset={24} />
        </div>
      ) : null}
    </div>
  );
});
