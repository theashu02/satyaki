"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export function useSpeechDictation(params: {
  getCurrentValue: () => string;
  onTranscript: (nextValue: string) => void;
  onUnsupported: (message: string) => void;
}) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const latestParamsRef = useRef(params);

  useEffect(() => {
    latestParamsRef.current = params;
  });

  const teardown = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      // Ignore already-stopped recognition instance
    }
    recognitionRef.current = null;
  }, []);

  useEffect(() => teardown, [teardown]);

  const toggleDictation = useCallback(() => {
    if (isListening) {
      teardown();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRec =
      win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;

    if (!SpeechRec) {
      latestParamsRef.current.onUnsupported(
        "Voice dictation is not supported in this browser.",
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    const currentText = latestParamsRef.current.getCurrentValue().trim();
    const baseText = currentText ? `${currentText} ` : "";

    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i]?.[0]?.transcript ?? "";
      }
      latestParamsRef.current.onTranscript(`${baseText}${transcript}`);
    };
    recognition.onerror = () => {
      teardown();
      setIsListening(false);
    };
    recognition.onend = () => {
      teardown();
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      teardown();
      setIsListening(false);
      latestParamsRef.current.onUnsupported(
        "Unable to start voice dictation.",
      );
    }
  }, [isListening, teardown]);

  return { isListening, toggleDictation };
}
