"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createDictationLevelTracker,
  type DictationLevelTracker,
  type SpeechLevelListener,
} from "./dictationAudioLevel";

export type DictationPhase = "idle" | "starting" | "listening";

export const SPEECH_UNSUPPORTED_MESSAGE =
  "Speech recognition is not supported in this browser. Try a browser with Web Speech API support.";

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

export interface SpeechRecognitionResultLike {
  readonly length: number;
  readonly isFinal: boolean;
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex?: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
  readonly message?: string;
}

export interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  lang: string;
  onstart?: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onsoundend?: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export interface DictationAccumulationState {
  baseText: string;
  finalizedText: string;
  finalizedCount?: number;
  interimSegments?: Readonly<Record<number, string>>;
}

function joinSegments(...parts: readonly string[]): string {
  let out = "";
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    out = out ? `${out} ${trimmed}` : trimmed;
  }
  return out;
}

export function reduceSpeechRecognitionEvent(
  state: DictationAccumulationState,
  event: SpeechRecognitionEventLike,
): {
  nextState: DictationAccumulationState;
  interimText: string;
  fullText: string;
} {
  const startIndex = Math.max(0, event.resultIndex ?? 0);
  let finalizedText = state.finalizedText;
  let finalizedCount = state.finalizedCount ?? 0;
  const interimSegments = { ...state.interimSegments };
  for (const index of Object.keys(interimSegments)) {
    if (Number(index) >= event.results.length) delete interimSegments[Number(index)];
  }

  for (let i = startIndex; i < event.results.length; i += 1) {
    const result = event.results[i];
    const chunk = result?.[0]?.transcript ?? "";
    if (result?.isFinal) {
      if (i >= finalizedCount) {
        finalizedText = joinSegments(finalizedText, chunk);
        finalizedCount = i + 1;
      }
      delete interimSegments[i];
    } else {
      interimSegments[i] = chunk;
    }
  }

  const nextState: DictationAccumulationState = {
    baseText: state.baseText,
    finalizedText,
    finalizedCount,
    interimSegments,
  };
  const interimText = joinSegments(...Object.values(interimSegments));
  const fullText = joinSegments(nextState.baseText, nextState.finalizedText, interimText);

  return { nextState, interimText, fullText };
}

export function formatSpeechRecognitionError(errorCode?: string): string | null {
  switch (errorCode) {
    case "aborted":
      return null;
    case "network":
      return "Speech recognition failed. Try another browser.";
    case "service-not-allowed":
      return "Speech recognition is unavailable or blocked in this browser. Check browser settings or try another browser.";
    case "not-allowed":
      return "Microphone permission was denied. Allow microphone access in your browser settings.";
    case "audio-capture":
      return "No microphone was detected. Check your audio input device and try again.";
    case "no-speech":
      return "No speech detected. Speak clearly into your microphone and try again.";
    case "language-not-supported":
      return "The speech recognition service does not support the selected language.";
    default:
      return "Voice dictation stopped unexpectedly. Please try again.";
  }
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  if (typeof win.SpeechRecognition === "function") return win.SpeechRecognition;
  if (typeof win.webkitSpeechRecognition === "function") return win.webkitSpeechRecognition;
  return null;
}

export function useSpeechDictation(params: {
  getCurrentValue: () => string;
  onTranscript: (nextValue: string) => void;
  onUnsupported: (message: string) => void;
  onStart?: () => void;
  onStop?: () => void;
  lang?: string;
}) {
  const [phase, setPhase] = useState<DictationPhase>("idle");

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const sessionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stoppingRef = useRef(false);
  const phaseRef = useRef<DictationPhase>("idle");
  const accumulationRef = useRef<DictationAccumulationState>({
    baseText: "",
    finalizedText: "",
  });
  const lastTranscriptLenRef = useRef(0);
  const lastTranscriptRef = useRef("");
  const latestParamsRef = useRef(params);

  const levelTrackerRef = useRef<DictationLevelTracker | null>(null);
  if (!levelTrackerRef.current) {
    levelTrackerRef.current = createDictationLevelTracker();
  }

  useEffect(() => {
    latestParamsRef.current = params;
  });

  const updatePhase = useCallback((next: DictationPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const teardown = useCallback(
    (mode: "ended" | "abort" = "abort", notifyStop = false) => {
      if (sessionTimerRef.current !== null) clearTimeout(sessionTimerRef.current);
      sessionTimerRef.current = null;
      stoppingRef.current = false;
      const rec = recognitionRef.current;
      const wasActive = phaseRef.current !== "idle" || Boolean(rec);
      recognitionRef.current = null;
      lastTranscriptLenRef.current = 0;
      lastTranscriptRef.current = "";
      accumulationRef.current = { baseText: "", finalizedText: "" };

      levelTrackerRef.current?.stop();
      updatePhase("idle");

      if (rec) {
        rec.onstart = null;
        rec.onaudiostart = null;
        rec.onsoundstart = null;
        rec.onspeechstart = null;
        rec.onspeechend = null;
        rec.onsoundend = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          if (mode === "abort" && typeof rec.abort === "function") {
            rec.abort();
          } else if (mode !== "ended") {
            rec.stop();
          }
        } catch {
          // Ignore already-stopped recognition instance
        }
      }

      if (notifyStop && wasActive) {
        latestParamsRef.current.onStop?.();
      }
    },
    [updatePhase],
  );

  useEffect(() => () => teardown("abort", false), [teardown]);

  const stopDictation = useCallback(
    (options?: { commit?: boolean }) => {
      if (!recognitionRef.current && phaseRef.current === "idle") return;
      if (options?.commit === false) {
        teardown("abort", false);
        return;
      }
      if (stoppingRef.current) return;
      stoppingRef.current = true;
      levelTrackerRef.current?.stop();
      if (sessionTimerRef.current !== null) clearTimeout(sessionTimerRef.current);

      sessionTimerRef.current = setTimeout(() => teardown("abort", true), 1500);
      try {
        recognitionRef.current?.stop();
      } catch {
        teardown("abort", true);
      }
    },
    [teardown],
  );

  const startDictation = useCallback(() => {
    if (phaseRef.current !== "idle" || recognitionRef.current) return;

    const SpeechRec = getSpeechRecognitionConstructor();
    if (!SpeechRec) {
      latestParamsRef.current.onUnsupported(SPEECH_UNSUPPORTED_MESSAGE);
      return;
    }

    updatePhase("starting");

    try {
      latestParamsRef.current.onStart?.();

      const recognition = new SpeechRec();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = latestParamsRef.current.lang ?? "en-US";

      const initialValue = latestParamsRef.current.getCurrentValue().trim();
      accumulationRef.current = {
        baseText: initialValue,
        finalizedText: "",
      };
      lastTranscriptLenRef.current = initialValue.length;
      lastTranscriptRef.current = initialValue;

      const enterListening = () => {
        if (recognitionRef.current !== recognition) return;
        if (stoppingRef.current) return;
        if (phaseRef.current === "listening") return;
        if (sessionTimerRef.current !== null) clearTimeout(sessionTimerRef.current);
        sessionTimerRef.current = null;
        updatePhase("listening");
        levelTrackerRef.current?.start();
        levelTrackerRef.current?.attachMicrophone();
      };

      recognition.onstart = enterListening;
      recognition.onaudiostart = enterListening;

      recognition.onsoundstart = () => {
        if (recognitionRef.current !== recognition) return;
        enterListening();
        levelTrackerRef.current?.notifySpeechActive(true);
      };

      recognition.onspeechstart = () => {
        if (recognitionRef.current !== recognition) return;
        enterListening();
        levelTrackerRef.current?.notifySpeechActive(true);
        levelTrackerRef.current?.notifySpeechPulse(0.75);
      };

      recognition.onspeechend = () => {
        if (recognitionRef.current !== recognition) return;
        levelTrackerRef.current?.notifySpeechActive(false);
      };

      recognition.onsoundend = () => {
        if (recognitionRef.current !== recognition) return;
        levelTrackerRef.current?.notifySpeechActive(false);
      };

      recognition.onresult = (event) => {
        if (recognitionRef.current !== recognition) return;
        enterListening();
        const { nextState, fullText } = reduceSpeechRecognitionEvent(
          accumulationRef.current,
          event,
        );
        accumulationRef.current = nextState;

        const delta = Math.abs(fullText.length - lastTranscriptLenRef.current);
        lastTranscriptLenRef.current = fullText.length;
        if (delta > 0) {
          const pulse = Math.min(1, 0.48 + delta * 0.045);
          levelTrackerRef.current?.notifySpeechPulse(pulse);
        }

        if (fullText !== lastTranscriptRef.current) {
          lastTranscriptRef.current = fullText;
          latestParamsRef.current.onTranscript(fullText);
        }
      };

      recognition.onerror = (event) => {
        if (recognitionRef.current !== recognition) return;
        const message = formatSpeechRecognitionError(event?.error);
        teardown("abort", true);
        if (message) {
          latestParamsRef.current.onUnsupported(message);
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        teardown("ended", true);
      };

      sessionTimerRef.current = setTimeout(() => {
        teardown("abort", true);
        latestParamsRef.current.onUnsupported(
          "Speech recognition did not start. Check microphone permission and try again.",
        );
      }, 15000);
      recognition.start();
    } catch (error) {
      teardown("abort", false);
      latestParamsRef.current.onUnsupported(
        error instanceof Error && error.name === "NotAllowedError"
          ? formatSpeechRecognitionError("not-allowed")!
          : SPEECH_UNSUPPORTED_MESSAGE,
      );
    }
  }, [teardown, updatePhase]);

  const toggleDictation = useCallback(() => {
    if (phaseRef.current !== "idle" || recognitionRef.current) {
      stopDictation({ commit: true });
      return;
    }
    startDictation();
  }, [startDictation, stopDictation]);

  const subscribeSpeechLevel = useCallback((listener: SpeechLevelListener) => {
    return levelTrackerRef.current?.subscribe(listener) ?? (() => {});
  }, []);

  return {
    phase,
    isListening: phase === "listening",
    subscribeSpeechLevel,
    startDictation,
    stopDictation,
    toggleDictation,
  };
}
