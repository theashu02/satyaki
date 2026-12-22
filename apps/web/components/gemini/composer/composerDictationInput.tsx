"use client";

import { memo, type ComponentProps } from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import type { SpeechLevelListener } from "@/hooks/speech/dictationAudioLevel";
import { ComposerTextInput } from "./composerTextInput";

const ButterflyWaveCanvas = dynamic(
  () => import("./butterflyWaveCanvas").then((mod) => mod.ButterflyWaveCanvas),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Loading voice waveform"
        className="flex h-6 w-full items-center px-6"
      >
        <Skeleton className="h-1 w-full motion-reduce:animate-none" />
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
    <div className="satyaki-composer-text relative min-w-0">
      <div
        inert={isListening}
        className={cn(
          "transition-opacity duration-250 ease-linear motion-reduce:transition-none",
          isListening ? "pointer-events-none opacity-0" : "opacity-100",
        )}
      >
        <ComposerTextInput {...inputProps} />
      </div>
      {isListening ? (
        <div className="pointer-events-none absolute inset-0 flex items-center">
          <ButterflyWaveCanvas subscribeSpeechLevel={subscribeSpeechLevel} horizontalInset={24} />
        </div>
      ) : null}
    </div>
  );
});
