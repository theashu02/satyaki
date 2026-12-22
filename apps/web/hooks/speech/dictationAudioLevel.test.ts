import { afterEach, describe, expect, it, mock } from "bun:test";
import { createDictationLevelTracker } from "./dictationAudioLevel";

const originals = new Map<string, PropertyDescriptor | undefined>();
function replaceGlobal(name: string, value: unknown) {
  if (!originals.has(name)) originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
afterEach(() => {
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  originals.clear();
});

function setup(failAt?: "context" | "analyser" | "source" | "connect") {
  const trackStop = mock(() => {});
  const close = mock(async () => {});
  const disconnect = mock(() => {});
  const stream = { getTracks: () => [{ stop: trackStop }] } as unknown as MediaStream;
  const captures: Array<(stream: MediaStream) => void> = [];
  const getUserMedia = mock(() => new Promise<MediaStream>((resolve) => captures.push(resolve)));
  const frames = new Map<number, FrameRequestCallback>();
  let nextId = 0;
  const motion = new EventTarget() as MediaQueryList;
  Object.defineProperty(motion, "matches", { writable: true, value: false });
  class FakeAudioContext {
    state = "running";
    close = close;
    constructor() {
      if (failAt === "context") throw new Error("context failed");
    }
    createAnalyser() {
      if (failAt === "analyser") throw new Error("analyser failed");
      return { fftSize: 1024, disconnect, getFloatTimeDomainData: () => {} };
    }
    createMediaStreamSource() {
      if (failAt === "source") throw new Error("source failed");
      return {
        disconnect,
        connect: () => {
          if (failAt === "connect") throw new Error("connect failed");
        },
      };
    }
  }
  replaceGlobal("window", { AudioContext: FakeAudioContext, matchMedia: () => motion });
  replaceGlobal("navigator", { mediaDevices: { getUserMedia } });
  replaceGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    frames.set(++nextId, cb);
    return nextId;
  });
  replaceGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  return {
    tracker: createDictationLevelTracker(),
    trackStop,
    close,
    disconnect,
    stream,
    captures,
    getUserMedia,
    frames,
    motion,
  };
}

describe("dictation microphone lifecycle", () => {
  it("coalesces pending capture and closes all resources on stop", async () => {
    const s = setup();
    s.tracker.start();
    s.tracker.attachMicrophone();
    s.tracker.attachMicrophone();
    expect(s.getUserMedia).toHaveBeenCalledTimes(1);
    s.captures[0]!(s.stream);
    await Promise.resolve();
    s.tracker.stop();
    expect(s.trackStop).toHaveBeenCalledTimes(1);
    expect(s.close).toHaveBeenCalledTimes(1);
    expect(s.disconnect).toHaveBeenCalledTimes(2);
    expect(s.frames.size).toBe(0);
  });

  it("stops a late stream without disrupting the next session", async () => {
    const s = setup();
    s.tracker.start();
    s.tracker.attachMicrophone();
    s.tracker.stop();
    s.tracker.start();
    s.tracker.attachMicrophone();
    s.captures[0]!(s.stream);
    await Promise.resolve();
    expect(s.trackStop).toHaveBeenCalledTimes(1);
    s.tracker.attachMicrophone();
    expect(s.getUserMedia).toHaveBeenCalledTimes(2);
    s.captures[1]!(s.stream);
    await Promise.resolve();
    s.tracker.stop();
    expect(s.trackStop).toHaveBeenCalledTimes(2);
    expect(s.close).toHaveBeenCalledTimes(1);
  });

  for (const failAt of ["context", "analyser", "source", "connect"] as const) {
    it(`releases acquired resources when ${failAt} setup throws`, async () => {
      const s = setup(failAt);
      s.tracker.start();
      s.tracker.attachMicrophone();
      s.captures[0]!(s.stream);
      await Promise.resolve();
      expect(s.trackStop).toHaveBeenCalledTimes(1);
      expect(s.close).toHaveBeenCalledTimes(failAt === "context" ? 0 : 1);
      s.tracker.stop();
      expect(s.frames.size).toBe(0);
    });
  }

  it("avoids capture and animation for reduced motion and cleans up preference listeners", () => {
    const s = setup();
    Object.defineProperty(s.motion, "matches", { value: true });
    s.tracker.start();
    s.tracker.attachMicrophone();
    expect(s.getUserMedia).toHaveBeenCalledTimes(0);
    expect(s.frames.size).toBe(0);
    s.tracker.stop();
    Object.defineProperty(s.motion, "matches", { value: false });
    s.motion.dispatchEvent(new Event("change"));
    expect(s.frames.size).toBe(0);
  });
});
