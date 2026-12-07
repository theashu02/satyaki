"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Measures textarea height on `requestAnimationFrame` without layout thrashing
 * and cancels any pending animation frame when unmounting.
 */
export function useAutoResizeTextarea(value: string) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rafRef = useRef<number | null>(null);
  const [isMultiline, setIsMultiline] = useState(false);

  const cancelPendingMeasure = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const scheduleMeasure = useCallback(
    (nextValue: string) => {
      cancelPendingMeasure();
      if (!nextValue) {
        setIsMultiline(false);
      }

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = "0px";
        const scrollH = el.scrollHeight;
        el.style.height = `${Math.min(Math.max(scrollH, 28), 184)}px`;
        const threshold = window.innerWidth <= 768 ? 50 : 38;
        setIsMultiline(
          Boolean(nextValue) && (/\n/.test(nextValue) || scrollH > threshold),
        );
      });
    },
    [cancelPendingMeasure],
  );

  useEffect(() => {
    if (!value && textareaRef.current) {
      textareaRef.current.style.height = "";
      setIsMultiline(false);
    }
  }, [value]);

  useEffect(() => cancelPendingMeasure, [cancelPendingMeasure]);

  return { textareaRef, isMultiline, scheduleMeasure };
}
