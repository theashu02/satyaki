# Speech dictation production review

Reviewed the uncommitted changes over `2e9694e6933a9b37a0a57482334bbff13fb2af93` on 2026-12-23. Verification applies to the working tree, not that commit alone.

## Fixes

- Detect `SpeechRecognition` / `webkitSpeechRecognition` directly. Remove the Brave exclusion and asynchronous browser-name check, preserving the initiating user gesture. Missing APIs show an accessible toast. Network, permission, language and service failures have distinct messages.
- Catch constructor/start failures and bound startup to 15 seconds. On an explicit stop, retain result handlers until `onend` so final words are committed; abort after 1.5 seconds if the engine never ends. Sending or navigating cancels immediately, ignoring stale events.
- Preserve unchanged interim segments and deduplicate finalized segments. Suppress identical transcript callbacks. Send now becomes available for a dictated draft, and the visually hidden textarea is inert while listening.
- Coalesce pending visualizer microphone capture. Stop late grants after cancellation/restart; register ownership of each audio resource before the next setup operation can fail. Disconnect nodes, stop tracks, close contexts and cancel animation callbacks on teardown.
- Stop continuous visualization and its extra microphone capture under reduced motion, including live preference changes. Redraw the static canvas only for initial layout, resize or theme changes. Remove observers, subscriptions and media-query listeners on unmount.
- Load the waveform with `next/dynamic`, with a height-preserving skeleton. Keep the recognizer startup synchronous. Track and cancel deferred focus callbacks, and ignore repeated keydown shortcut events.
- Restore the toast dismiss button's accessible name. Existing toast expiry timers already cancel on replacement and unmount.

## Measurements and decisions

Production build, headless Chromium, isolated profile, localhost, 1280 × 900 desktop viewport. Recognition events were stubbed; no external speech service or physical microphone was used. Measure steady-state animation after fonts and resize observers settle.

| Check | Before | After / decision |
| --- | --- | --- |
| Reduced-motion waveform redraws | 60–61 per second | 0 per second while layout/theme are stable |
| Extra visualizer microphone requests under reduced motion | 1 per session | 0 |
| Repeated pending `attachMicrophone()` calls | Could request twice | 1 request, asserted by regression test |
| Repeated identical recognition result | Repeated transcript callback | 1 callback, asserted by regression test |
| Waveform code | Loaded with composer | Separate 2,746-byte chunk (1,453 bytes gzip), absent before dictation |
| Page script bytes observed shortly after navigation, including prefetch | 1,255,608 decoded bytes | 1,256,203; net +595 bytes across correctness fixes and splitting. No overall page-load speedup claimed. |
| RMS, 1,024 float samples | Main thread: median 0.000795 ms per call | Worker round trip: median 0.0333 ms; no worker introduced |

RMS benchmark used the application's actual helper, 10,000 warmup calls, then five batches of 20,000 calls. Worker comparison used the same helper, one warmup message, then five batches of 1,000 sequential structured-clone round trips. Main-thread range: 0.0007–0.000975 ms; worker range: 0.0321–0.0367 ms. These are local microbenchmarks, not mobile-device or field results. Sampling already reuses a 1,024-float buffer and runs at most once per 30 ms; waveform arrays are bounded by canvas width. No heavy speech DSP exists to offload.

`SpeechRecognition` is [exposed to Window](https://webaudio.github.io/web-speech-api/). Microphone acquisition through `navigator.mediaDevices` is also [Window-only](https://www.w3.org/TR/mediacapture-streams/). `AudioContext` and `AnalyserNode` are [Window-exposed APIs](https://webaudio.github.io/web-audio-api/). Plain numeric computation and [OffscreenCanvas rendering](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) can run in a worker; custom audio DSP can use AudioWorklet. None provides an evidenced benefit for this small visualization, so no worker infrastructure or dependency was added.

## Verification

- `bun run check-types`
- `bun run lint` (workspace scripts enforce `--max-warnings 0`)
- `bun test apps/web`
- `bun run build`
- Added tests for partial audio setup failures, late microphone grants, request coalescing, animation cleanup, reduced motion, transcript deduplication, final results on stop and stale recognition callbacks. Inverting the pending-capture guard caused the lifecycle tests to fail; restored the implementation afterwards.
- Browser scenarios: missing API toast/dismiss, Brave-like capability exposure, prefixed API, throwing constructor, service/network errors, startup timeout, stop timeout, route-unmount cleanup and live reduced-motion changes. Final result delivery and Send availability passed in the composer. Screenshots checked the existing composer layout; no uncaught page errors occurred.
- With a successful stubbed connector endpoint, the composer consumers issued one shared request. No backend request path or query-cache policy changed.

## Remaining limitations

- Browser capability exposure does not guarantee an operational recognition service. Real Brave/Safari/mobile builds, physical microphone permissions and remote recognition availability still need device testing. Browser scenarios used controlled API stubs; startup timeout was accelerated in the test harness.
- The Web Speech implementation owns its recording stream. The app can call stop/abort, but cannot enumerate or directly stop that internal stream. All separately acquired visualizer tracks are explicitly stopped.
- `getUserMedia()` has no cancellation signal for an outstanding permission prompt. Late returned tracks are stopped immediately after cancellation.
- Stop waits up to 1.5 seconds for final recognition results; beyond that it commits the last received text. Startup gives up after 15 seconds and allows retry.
- No production Core Web Vitals or low-end-device measurements were available. The existing overall page bundle remains substantial; the measured waveform savings alone do not establish faster LCP or INP.
