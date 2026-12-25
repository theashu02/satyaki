import { setTimeout as delay } from "node:timers/promises";

export function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return typeof Bun !== "undefined" ? Bun.sleep(ms) : delay(ms);
  }
  if (signal.aborted) {
    return Promise.reject(
      signal.reason ?? new DOMException("Aborted", "AbortError"),
    );
  }
  return delay(ms, undefined, { signal });
}

export function createLinkedTimeoutSignal(
  timeoutMs: number,
  parentSignal: AbortSignal | undefined,
  timeoutMessage: string,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  if (parentSignal?.aborted) {
    controller.abort(parentSignal.reason);
    return { signal: controller.signal, cleanup: () => {} };
  }

  const onParentAbort = () => controller.abort(parentSignal?.reason);
  parentSignal?.addEventListener("abort", onParentAbort, { once: true });

  const clampedMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 1;
  const timer = setTimeout(() => {
    controller.abort(new DOMException(timeoutMessage, "TimeoutError"));
  }, clampedMs);
  timer.unref?.();

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener("abort", onParentAbort);
    },
  };
}
