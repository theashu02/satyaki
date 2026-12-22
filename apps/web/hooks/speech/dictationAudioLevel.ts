export interface SpeechLevelSample {
  rawLevel: number;
  level: number;
  flicker: number;
  isSpeaking: boolean;
}

export type SpeechLevelListener = (sample: SpeechLevelSample) => void;

const ANALYSER_FFT_SIZE = 1024;
const RMS_GAIN = 15;
const NOISE_FLOOR = 0.1;
const MID_KNEE = 0.75;
const SMOOTHING_ALPHA = 0.25;
const FLICKER_DECAY = 0.35;
const TICK_INTERVAL_MS = 30;
const PAUSE_HOLD_TICKS = 3;
const SPEAKING_ON_THRESHOLD = 0.08;
const SPEAKING_OFF_THRESHOLD = 0.03;
const SPEECH_PULSE_HOLD_MS = 280;

export function computeAudioRms(samples: ArrayLike<number>): number {
  const len = samples.length;
  if (len === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < len; i += 1) {
    const v = samples[i] ?? 0;
    sumSq += v * v;
  }
  return Math.sqrt(sumSq / len);
}

export function mapRmsToSpeechLevel(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  const gained = Math.min(1, Math.max(0, rms * RMS_GAIN));
  if (gained <= NOISE_FLOOR) return 0;
  if (gained < MID_KNEE) {
    return ((gained - NOISE_FLOOR) / (MID_KNEE - NOISE_FLOOR)) * MID_KNEE;
  }
  return MID_KNEE + ((gained - MID_KNEE) / (1 - MID_KNEE)) * (1 - MID_KNEE);
}

export function computeButterflyBarHeight(
  minBarHeight: number,
  maxBarHeight: number,
  normalizedLevel: number,
): number {
  const clamped = Number.isFinite(normalizedLevel) ? Math.min(1, Math.max(0, normalizedLevel)) : 0;
  if (clamped <= 0) return minBarHeight;
  const midHeight = maxBarHeight * MID_KNEE;
  if (clamped < MID_KNEE) {
    return minBarHeight + (clamped / MID_KNEE) * (midHeight - minBarHeight);
  }
  return midHeight + ((clamped - MID_KNEE) / (1 - MID_KNEE)) * (maxBarHeight - midHeight);
}

export function stepSmoothedSpeechLevel(
  current: number,
  target: number,
  alpha = SMOOTHING_ALPHA,
): number {
  const next = current + (target - current) * alpha;
  return next < 0.002 ? 0 : Math.min(1, Math.max(0, next));
}

export interface DictationLevelTracker {
  subscribe: (listener: SpeechLevelListener) => () => void;
  start: () => void;
  stop: () => void;
  attachMicrophone: () => void;
  notifySpeechActive: (active: boolean) => void;
  notifySpeechPulse: (intensity?: number) => void;
  isRunning: () => boolean;
}

type AudioContextConstructor = new () => AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function createDictationLevelTracker(options?: {
  onSpeakingChange?: (isSpeaking: boolean) => void;
}): DictationLevelTracker {
  const listeners = new Set<SpeechLevelListener>();
  let running = false;
  let sessionToken = 0;
  let microphonePending = false;
  let motionPreference: MediaQueryList | null = null;

  let rafId: number | null = null;
  let lastTickAt = 0;
  let smoothedLevel = 0;
  let targetLevel = 0;
  let lastNonZeroLevel = 0;
  let silentTickCount = 0;
  let flicker = 0;
  let speaking = false;

  // Fallback speech-event state when Web Audio analyser is absent or silent
  let eventSpeechActive = false;
  let pulseUntil = 0;
  let pulseIntensity = 0;
  let phaseOffset = 0;

  // Web Audio resources (cleaned up strictly on stop)
  let audioContext: AudioContext | null = null;
  let mediaStream: MediaStream | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let analyserNode: AnalyserNode | null = null;
  let timeDomainBuffer: Float32Array<ArrayBuffer> | null = null;
  let hasLiveAudioSignal = false;

  const emit = (sample: SpeechLevelSample) => {
    for (const listener of listeners) {
      listener(sample);
    }
  };

  const setSpeaking = (next: boolean) => {
    if (speaking === next) return;
    speaking = next;
    options?.onSpeakingChange?.(next);
  };

  const cleanupAudioResources = () => {
    if (sourceNode) {
      try {
        sourceNode.disconnect();
      } catch {
        // Ignore already-disconnected audio node
      }
      sourceNode = null;
    }
    if (analyserNode) {
      try {
        analyserNode.disconnect();
      } catch {
        // Ignore already-disconnected analyser node
      }
      analyserNode = null;
    }
    timeDomainBuffer = null;
    hasLiveAudioSignal = false;

    if (mediaStream) {
      for (const track of mediaStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      mediaStream = null;
    }

    if (audioContext) {
      const ctx = audioContext;
      audioContext = null;
      if (ctx.state !== "closed") {
        void ctx.close().catch(() => {
          // Ignore close errors during teardown
        });
      }
    }
  };

  const sampleTargetLevel = (now: number): number => {
    let micLevel = 0;
    if (analyserNode && timeDomainBuffer) {
      analyserNode.getFloatTimeDomainData(timeDomainBuffer);
      const rms = computeAudioRms(timeDomainBuffer);
      micLevel = mapRmsToSpeechLevel(rms);
      if (micLevel > 0.02) {
        hasLiveAudioSignal = true;
      }
    }

    // Synthetic cadence fallback when Web Audio isn't active or hasn't reported signal
    let eventLevel = 0;
    if (!hasLiveAudioSignal) {
      const hasRecentPulse = now < pulseUntil;
      if (hasRecentPulse || eventSpeechActive) {
        phaseOffset += 0.42;
        const modulation =
          0.68 + 0.22 * Math.sin(phaseOffset * 1.7) + 0.1 * Math.cos(phaseOffset * 3.1);
        const base = hasRecentPulse ? Math.max(0.42, pulseIntensity) : 0.34;
        eventLevel = Math.min(1, Math.max(0, base * modulation));
      }
    }

    const rawLevel = Math.max(micLevel, eventLevel);
    if (rawLevel > 0) {
      silentTickCount = 0;
      lastNonZeroLevel = rawLevel;
      return rawLevel;
    }

    // Hold last amplitude briefly (~90ms = 3 ticks) before decaying smoothly on pauses
    silentTickCount += 1;
    if (silentTickCount <= PAUSE_HOLD_TICKS) {
      return lastNonZeroLevel * 0.7;
    }
    lastNonZeroLevel = 0;
    return 0;
  };

  const frame = (now: number) => {
    if (!running || motionPreference?.matches) return;

    if (now - lastTickAt >= TICK_INTERVAL_MS) {
      const nextTarget = sampleTargetLevel(now);
      const transient = Math.abs(nextTarget - targetLevel);
      targetLevel = nextTarget;
      flicker = Math.min(1, Math.max(flicker * (1 - FLICKER_DECAY), transient * 2.2));
      lastTickAt = now;
    } else {
      flicker *= 0.9;
      if (flicker < 0.004) flicker = 0;
    }

    smoothedLevel = stepSmoothedSpeechLevel(smoothedLevel, targetLevel);

    if (!speaking && smoothedLevel >= SPEAKING_ON_THRESHOLD) {
      setSpeaking(true);
    } else if (speaking && smoothedLevel <= SPEAKING_OFF_THRESHOLD && !eventSpeechActive) {
      setSpeaking(false);
    }

    emit({
      rawLevel: targetLevel,
      level: smoothedLevel,
      flicker: smoothedLevel > 0.02 ? flicker : 0,
      isSpeaking: speaking,
    });

    if (running && !motionPreference?.matches && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(frame);
    }
  };

  const handleMotionChange = () => {
    if (!running) return;
    if (motionPreference?.matches) {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      sessionToken += 1;
      microphonePending = false;
      cleanupAudioResources();
    } else {
      if (rafId === null && typeof requestAnimationFrame === "function") {
        rafId = requestAnimationFrame(frame);
      }
      attachMicrophone();
    }
  };

  const start = () => {
    if (running) return;
    running = true;
    sessionToken += 1;
    lastTickAt = 0;
    smoothedLevel = 0;
    targetLevel = 0;
    lastNonZeroLevel = 0;
    silentTickCount = 0;
    flicker = 0;
    eventSpeechActive = false;
    pulseUntil = 0;
    pulseIntensity = 0;
    hasLiveAudioSignal = false;
    setSpeaking(false);

    motionPreference =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    motionPreference?.addEventListener("change", handleMotionChange);
    if (!motionPreference?.matches && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(frame);
    }
  };

  const connectStreamToAnalyser = (stream: MediaStream) => {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) throw new Error("Web Audio is unavailable");

    const ctx = new AudioCtx();
    audioContext = ctx;
    const analyser = ctx.createAnalyser();
    analyserNode = analyser;
    analyser.fftSize = ANALYSER_FFT_SIZE;
    analyser.smoothingTimeConstant = 0.5;
    const source = ctx.createMediaStreamSource(stream);
    sourceNode = source;
    source.connect(analyser);

    timeDomainBuffer = new Float32Array(
      new ArrayBuffer(analyser.fftSize * Float32Array.BYTES_PER_ELEMENT),
    );

    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {
        // Ignore autoplay resume errors
      });
    }
  };

  const attachMicrophone = () => {
    if (!running || motionPreference?.matches || microphonePending || audioContext || mediaStream)
      return;
    if (
      typeof navigator === "undefined" ||
      typeof navigator.mediaDevices?.getUserMedia !== "function"
    ) {
      return;
    }
    if (!getAudioContextConstructor()) return;

    const token = sessionToken;
    microphonePending = true;
    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Guard against stop() or restart while permission/stream was resolving
        if (!running || token !== sessionToken) {
          for (const track of stream.getTracks()) {
            try {
              track.stop();
            } catch {
              // Ignore
            }
          }
          return;
        }

        // Own each resource before the next operation can throw.
        mediaStream = stream;
        connectStreamToAnalyser(stream);
      } catch {
        if (token === sessionToken) cleanupAudioResources();
        // Gracefully fall back to Web Speech API speech events when mic capture is unavailable
      } finally {
        if (token === sessionToken) microphonePending = false;
      }
    })();
  };

  const stop = () => {
    sessionToken += 1;
    running = false;
    microphonePending = false;
    motionPreference?.removeEventListener("change", handleMotionChange);
    motionPreference = null;
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    cleanupAudioResources();
    smoothedLevel = 0;
    targetLevel = 0;
    lastNonZeroLevel = 0;
    silentTickCount = 0;
    flicker = 0;
    eventSpeechActive = false;
    pulseUntil = 0;
    pulseIntensity = 0;
    setSpeaking(false);
    emit({ rawLevel: 0, level: 0, flicker: 0, isSpeaking: false });
  };

  const notifySpeechActive = (active: boolean) => {
    if (!running) return;
    eventSpeechActive = active;
    if (active) {
      pulseIntensity = Math.max(pulseIntensity, 0.55);
      pulseUntil = Math.max(pulseUntil, performance.now() + SPEECH_PULSE_HOLD_MS);
    }
  };

  const notifySpeechPulse = (intensity = 0.72) => {
    if (!running) return;
    const clamped = Math.min(1, Math.max(0.2, intensity));
    pulseIntensity = clamped;
    pulseUntil = performance.now() + SPEECH_PULSE_HOLD_MS;
    flicker = Math.min(1, flicker + 0.45);
  };

  const subscribe = (listener: SpeechLevelListener) => {
    listeners.add(listener);
    listener({
      rawLevel: targetLevel,
      level: smoothedLevel,
      flicker,
      isSpeaking: speaking,
    });
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    subscribe,
    start,
    stop,
    attachMicrophone,
    notifySpeechActive,
    notifySpeechPulse,
    isRunning: () => running,
  };
}
