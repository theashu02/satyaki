"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Ephemeral boolean/message state that automatically clears after `durationMs`
 * and cancels pending timers on unmount or re-trigger to avoid memory leaks.
 */
export function useTransientFlag(durationMs = 1800) {
  const [active, setActive] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActive(false);
  }, []);

  const trigger = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setActive(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setActive(false);
    }, durationMs);
  }, [durationMs]);

  useEffect(() => clear, [clear]);

  return { active, trigger, clear };
}

export function useTransientMessage(durationMs = 2600) {
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setMessage(null);
  }, []);

  const show = useCallback(
    (nextMessage: string) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setMessage(nextMessage);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setMessage(null);
      }, durationMs);
    },
    [durationMs],
  );

  useEffect(() => clear, [clear]);

  return { message, show, clear };
}
