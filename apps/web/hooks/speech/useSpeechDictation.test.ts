import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Toast } from "@repo/ui/toast";
import composerReducer, {
  clearDictationTranscript,
  commitDictationTranscript,
  setDictationTranscript,
} from "@/store/slices/composerSlice";
import {
  computeAudioRms,
  computeButterflyBarHeight,
  createDictationLevelTracker,
  mapRmsToSpeechLevel,
  stepSmoothedSpeechLevel,
  type SpeechLevelSample,
} from "./dictationAudioLevel";
import {
  SPEECH_UNSUPPORTED_MESSAGE,
  formatSpeechRecognitionError,
  reduceSpeechRecognitionEvent,
  type DictationAccumulationState,
  type SpeechRecognitionResultLike,
  type SpeechRecognitionInstance,
  useSpeechDictation,
} from "./useSpeechDictation";

function makeResult(transcript: string, isFinal: boolean): SpeechRecognitionResultLike {
  return {
    0: { transcript },
    length: 1,
    isFinal,
  };
}

describe("useSpeechDictation helpers", () => {
  it("streams real-time interim English words and commits finalized segments without duplication", () => {
    let state: DictationAccumulationState = {
      baseText: "Draft:",
      finalizedText: "",
    };

    const step1 = reduceSpeechRecognitionEvent(state, {
      resultIndex: 0,
      results: [makeResult("hello", false)],
    });
    state = step1.nextState;
    expect(step1.interimText).toBe("hello");
    expect(step1.fullText).toBe("Draft: hello");
    expect(state.finalizedText).toBe("");

    const step2 = reduceSpeechRecognitionEvent(state, {
      resultIndex: 0,
      results: [makeResult("hello world", false)],
    });
    state = step2.nextState;
    expect(step2.interimText).toBe("hello world");
    expect(step2.fullText).toBe("Draft: hello world");

    const step3 = reduceSpeechRecognitionEvent(state, {
      resultIndex: 0,
      results: [makeResult("hello world", true), makeResult("how are", false)],
    });
    state = step3.nextState;
    expect(state.finalizedText).toBe("hello world");
    expect(step3.interimText).toBe("how are");
    expect(step3.fullText).toBe("Draft: hello world how are");

    const step4 = reduceSpeechRecognitionEvent(state, {
      resultIndex: 1,
      results: [makeResult("hello world", true), makeResult("how are you today", true)],
    });
    state = step4.nextState;
    expect(state.finalizedText).toBe("hello world how are you today");
    expect(step4.interimText).toBe("");
    expect(step4.fullText).toBe("Draft: hello world how are you today");
  });

  it("handles empty initial input cleanly without leading whitespace", () => {
    const res = reduceSpeechRecognitionEvent(
      { baseText: "", finalizedText: "" },
      {
        resultIndex: 0,
        results: [makeResult("  build a dashboard  ", false)],
      },
    );
    expect(res.fullText).toBe("build a dashboard");
  });

  it("retains unchanged interim segments and removes withdrawn hypotheses", () => {
    const first = reduceSpeechRecognitionEvent(
      { baseText: "", finalizedText: "" },
      { resultIndex: 0, results: [makeResult("hello", false), makeResult("world", false)] },
    );
    const second = reduceSpeechRecognitionEvent(first.nextState, {
      resultIndex: 1,
      results: [makeResult("hello", false), makeResult("there", false)],
    });
    expect(second.fullText).toBe("hello there");
    const third = reduceSpeechRecognitionEvent(second.nextState, {
      resultIndex: 1,
      results: [makeResult("hello", false)],
    });
    expect(third.fullText).toBe("hello");
  });

  it("does not append previously finalized results when a full result list repeats", () => {
    const event = { resultIndex: 0, results: [makeResult("hello", true)] };
    const first = reduceSpeechRecognitionEvent({ baseText: "", finalizedText: "" }, event);
    expect(reduceSpeechRecognitionEvent(first.nextState, event).fullText).toBe("hello");
  });

  it("distinguishes network, service, language and permission failures", () => {
    expect(formatSpeechRecognitionError("aborted")).toBeNull();
    expect(formatSpeechRecognitionError("network")).toBe(
      "Speech recognition failed. Try another browser.",
    );
    expect(formatSpeechRecognitionError("service-not-allowed")).toContain("unavailable or blocked");
    expect(formatSpeechRecognitionError("language-not-supported")).toContain("selected language");
    expect(formatSpeechRecognitionError("not-allowed")).toContain(
      "Microphone permission was denied",
    );
    expect(formatSpeechRecognitionError("audio-capture")).toContain("No microphone was detected");
    expect(formatSpeechRecognitionError("no-speech")).toContain("No speech detected");
    expect(formatSpeechRecognitionError("unknown-code")).toContain(
      "Voice dictation stopped unexpectedly",
    );
  });
});

describe("speech recognition session", () => {
  it("feature-detects constructors, retains final results on stop, and ignores stale callbacks", () => {
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    let recognition: SpeechRecognitionInstance;
    let starts = 0;
    let stops = 0;
    let aborts = 0;
    let commits = 0;
    const transcripts: string[] = [];
    const messages: string[] = [];
    const browser: { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown } = {};
    Object.defineProperty(globalThis, "window", { configurable: true, value: browser });
    let hook!: ReturnType<typeof useSpeechDictation>;
    function Probe() {
      hook = useSpeechDictation({
        getCurrentValue: () => "",
        onTranscript: (text) => transcripts.push(text),
        onUnsupported: (message) => messages.push(message),
        onStop: () => {
          commits++;
        },
      });
      return null;
    }
    try {
      renderToStaticMarkup(createElement(Probe));
      hook.startDictation();
      expect(messages).toEqual([SPEECH_UNSUPPORTED_MESSAGE]);
      browser.webkitSpeechRecognition = class implements SpeechRecognitionInstance {
        continuous = false;
        interimResults = false;
        lang = "";
        onresult: SpeechRecognitionInstance["onresult"] = null;
        onerror: SpeechRecognitionInstance["onerror"] = null;
        onend: SpeechRecognitionInstance["onend"] = null;
        constructor() {
          recognition = this;
        }
        start() {
          starts++;
        }
        stop() {
          stops++;
        }
        abort() {
          aborts++;
        }
      };
      hook.startDictation();
      hook.startDictation();
      expect(starts).toBe(1);
      const result = { resultIndex: 0, results: [makeResult("hello", false)] };
      recognition!.onresult?.(result);
      recognition!.onresult?.(result);
      expect(transcripts).toEqual(["hello"]);
      hook.stopDictation();
      expect(stops).toBe(1);
      expect(commits).toBe(0);
      recognition!.onresult?.({ resultIndex: 0, results: [makeResult("hello final", true)] });
      recognition!.onend?.();
      expect(transcripts).toEqual(["hello", "hello final"]);
      expect(commits).toBe(1);
      expect(recognition!.onresult).toBeNull();

      hook.startDictation();
      const staleResult = recognition!.onresult;
      hook.stopDictation({ commit: false });
      expect(aborts).toBe(1);
      hook.startDictation();
      staleResult?.({ resultIndex: 0, results: [makeResult("stale", true)] });
      expect(transcripts).toEqual(["hello", "hello final"]);
      recognition!.onerror?.({ error: "network" });
      expect(messages.at(-1) ?? null).toBe(formatSpeechRecognitionError("network"));
      expect(recognition!.onend).toBeNull();

      browser.SpeechRecognition = class {
        constructor() {
          throw new Error("Unavailable");
        }
      };
      hook.startDictation();
      expect(messages.at(-1)).toBe(SPEECH_UNSUPPORTED_MESSAGE);
    } finally {
      hook?.stopDictation({ commit: false });
      if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});

describe("@repo/ui/toast component", () => {
  it("renders assertive alert markup for warning speech toasts with dismiss control", () => {
    const html = renderToStaticMarkup(
      createElement(Toast, {
        open: true,
        variant: "warning",
        onDismiss: () => {},
        children: SPEECH_UNSUPPORTED_MESSAGE,
      }),
    );

    expect(html).toContain('data-slot="toast"');
    expect(html).toContain('data-variant="warning"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');
    expect(html).toContain('aria-label="Dismiss notification"');
    expect(html).toContain(SPEECH_UNSUPPORTED_MESSAGE);
  });

  it("renders polite status markup for informational/success toasts and returns empty when closed", () => {
    const successHtml = renderToStaticMarkup(
      createElement(Toast, {
        variant: "success",
        title: "Saved",
        description: "Synced preferences",
        position: "bottom-right",
      }),
    );

    expect(successHtml).toContain('data-variant="success"');
    expect(successHtml).toContain('role="status"');
    expect(successHtml).toContain('aria-live="polite"');
    expect(successHtml).toContain("Saved");
    expect(successHtml).toContain("Synced preferences");
    expect(successHtml).not.toContain("Dismiss notification");

    const closedHtml = renderToStaticMarkup(
      createElement(Toast, {
        open: false,
        variant: "warning",
        children: SPEECH_UNSUPPORTED_MESSAGE,
      }),
    );
    expect(closedHtml).toBe("");
  });
});

describe("dictationAudioLevel helpers", () => {
  it("computes exact RMS over PCM samples", () => {
    expect(computeAudioRms([])).toBe(0);
    expect(computeAudioRms([0, 0, 0, 0])).toBe(0);
    expect(computeAudioRms([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5, 6);
  });

  it("applies Gemini gain (15x) and piecewise noise-floor curve", () => {
    expect(mapRmsToSpeechLevel(0)).toBe(0);
    expect(mapRmsToSpeechLevel(0.005)).toBe(0);
    expect(mapRmsToSpeechLevel(0.1 / 15)).toBe(0);
    expect(mapRmsToSpeechLevel(0.425 / 15)).toBeCloseTo(0.375, 4);
    expect(mapRmsToSpeechLevel(0.75 / 15)).toBeCloseTo(0.75, 4);
    expect(mapRmsToSpeechLevel(0.2)).toBe(1);
    expect(mapRmsToSpeechLevel(Number.NaN)).toBe(0);
  });

  it("maps normalized vocal levels to Gemini butterfly-wave bar heights", () => {
    expect(computeButterflyBarHeight(4, 24, 0)).toBe(4);
    expect(computeButterflyBarHeight(4, 24, -0.5)).toBe(4);
    expect(computeButterflyBarHeight(4, 24, 0.75)).toBeCloseTo(18, 4);
    expect(computeButterflyBarHeight(4, 24, 1)).toBeCloseTo(24, 4);
    expect(computeButterflyBarHeight(4, 24, 2)).toBeCloseTo(24, 4);
  });

  it("exponentially smooths speech levels and snaps tiny tails to zero", () => {
    expect(stepSmoothedSpeechLevel(0, 1)).toBeCloseTo(0.25, 6);
    expect(stepSmoothedSpeechLevel(0.25, 1)).toBeCloseTo(0.4375, 6);
    expect(stepSmoothedSpeechLevel(0.001, 0)).toBe(0);
  });

  it("tracks speaking pulses, decays during pauses, and cleans up rAF on stop", () => {
    const origRaf = globalThis.requestAnimationFrame;
    const origCaf = globalThis.cancelAnimationFrame;

    let nextRafId = 1;
    const rafSlot: { cb: FrameRequestCallback | null } = { cb: null };
    let cancelledId: number | null = null;

    globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
      rafSlot.cb = cb;
      return nextRafId++;
    };
    globalThis.cancelAnimationFrame = (id: number) => {
      cancelledId = id;
      rafSlot.cb = null;
    };

    try {
      const speakingTransitions: boolean[] = [];
      const samples: SpeechLevelSample[] = [];

      const tracker = createDictationLevelTracker({
        onSpeakingChange: (s) => speakingTransitions.push(s),
      });
      const unsub = tracker.subscribe((sample) => samples.push(sample));

      tracker.start();
      expect(tracker.isRunning()).toBe(true);
      expect(rafSlot.cb).not.toBeNull();

      tracker.notifySpeechActive(true);
      tracker.notifySpeechPulse(0.85);
      let now = performance.now() + 40;
      for (let i = 0; i < 6; i += 1) {
        rafSlot.cb?.(now);
        now += 40;
      }

      const activeSample = samples[samples.length - 1];
      expect(activeSample?.rawLevel ?? 0).toBeGreaterThan(0.15);
      expect(activeSample?.level ?? 0).toBeGreaterThan(0.15);
      expect(activeSample?.isSpeaking).toBe(true);
      expect(speakingTransitions).toContain(true);

      tracker.notifySpeechActive(false);
      now += 400;
      for (let i = 0; i < 25; i += 1) {
        rafSlot.cb?.(now);
        now += 40;
      }

      const pausedSample = samples[samples.length - 1];
      expect(pausedSample?.rawLevel).toBe(0);
      expect(pausedSample?.level).toBe(0);
      expect(pausedSample?.flicker).toBe(0);
      expect(pausedSample?.isSpeaking).toBe(false);
      expect(speakingTransitions[speakingTransitions.length - 1]).toBe(false);

      tracker.stop();
      expect(tracker.isRunning()).toBe(false);
      expect(cancelledId).not.toBeNull();
      expect(rafSlot.cb).toBeNull();

      unsub();
    } finally {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCaf;
    }
  });
});

describe("composerSlice dictation buffering", () => {
  it("buffers dictated transcript in Redux without modifying draft until committed on stop", () => {
    let state = composerReducer(undefined, { type: "@@INIT" });
    expect(state.draft).toBe("");
    expect(state.dictationTranscript).toBe("");
    const initialRevision = state.draftRevision;

    state = composerReducer(state, setDictationTranscript("Hello world"));
    expect(state.dictationTranscript).toBe("Hello world");
    expect(state.draft).toBe("");
    expect(state.draftRevision).toBe(initialRevision);

    state = composerReducer(state, setDictationTranscript("Hello world from Satyaki"));
    expect(state.dictationTranscript).toBe("Hello world from Satyaki");
    expect(state.draft).toBe("");
    expect(state.draftRevision).toBe(initialRevision);

    state = composerReducer(state, commitDictationTranscript());
    expect(state.draft).toBe("Hello world from Satyaki");
    expect(state.draftRevision).toBe(initialRevision + 1);
    expect(state.dictationTranscript).toBe("");

    state = composerReducer(state, commitDictationTranscript());
    expect(state.draft).toBe("Hello world from Satyaki");
    expect(state.draftRevision).toBe(initialRevision + 1);

    state = composerReducer(state, setDictationTranscript("discard me"));
    state = composerReducer(state, clearDictationTranscript());
    expect(state.dictationTranscript).toBe("");
  });
});
