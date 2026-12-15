"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Shared auto-resetting state hook that cancels pending timers cleanly on re-trigger or unmount.
 */
function useAutoResetState<T>(initialValue: T, durationMs: number) {
  const [value, setValue] = useState<T>(initialValue);
  const timerRef = useRef<number | null>(null);
  const initialRef = useRef(initialValue);
  const mountedRef = useRef(false);

  const cancelTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clear = useCallback(() => {
    cancelTimer();
    if (mountedRef.current) {
      setValue(initialRef.current);
    }
  }, [cancelTimer]);

  const setTransient = useCallback(
    (nextValue: T) => {
      // Clipboard/share promises can settle after the consuming UI unmounts.
      if (!mountedRef.current) return;
      cancelTimer();
      setValue(nextValue);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setValue(initialRef.current);
      }, durationMs);
    },
    [cancelTimer, durationMs],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelTimer();
    };
  }, [cancelTimer]);

  return { value, setTransient, clear };
}

export function useTransientFlag(durationMs = 1800) {
  const {
    value: active,
    setTransient,
    clear,
  } = useAutoResetState(false, durationMs);
  const trigger = useCallback(() => setTransient(true), [setTransient]);
  return { active, trigger, clear };
}

export function useTransientMessage(durationMs = 2600) {
  const {
    value: message,
    setTransient,
    clear,
  } = useAutoResetState<string | null>(null, durationMs);
  return { message, show: setTransient, clear };
}
