/**
 * Pure asynchronous scheduling and cancellation helpers.
 * All timers and AbortSignal listeners detach cleanly to avoid leaks.
 */

export function createEntityId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Resolves `true` after `ms` or `false` immediately if `signal` aborts.
 * Removes both timer and abort listener once settled so zero handles leak.
 */
export function waitCancelable(
  ms: number,
  signal: AbortSignal,
): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timerId);
      resolve(false);
    };

    const timerId = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Defers non-urgent work to browser idle time so user input stays responsive.
 * Returns a cancellation function suitable for `useEffect` cleanup.
 */
export function scheduleIdleTask(task: () => void, fallbackDelayMs = 180): () => void {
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
