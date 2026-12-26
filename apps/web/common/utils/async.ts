export function createEntityId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return error instanceof DOMException && error.name === "AbortError";
}

export function scheduleIdleTask(
  task: () => void,
  fallbackDelayMs = 180,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof win.requestIdleCallback === "function") {
    const idleId = win.requestIdleCallback(task, { timeout: 600 });
    return () => {
      win.cancelIdleCallback?.(idleId);
    };
  }

  const timerId = window.setTimeout(task, fallbackDelayMs);
  return () => {
    window.clearTimeout(timerId);
  };
}
