"use client";

import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

const MIN_TEXTAREA_HEIGHT_PX = 32;
const MAX_TEXTAREA_HEIGHT_PX = 184;

export function useAutoResizeTextarea(
  value: string,
  externalRef?: RefObject<HTMLTextAreaElement | null>,
) {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = externalRef ?? internalRef;

  const syncHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;

    el.style.height = `${MIN_TEXTAREA_HEIGHT_PX}px`;
    const scrollH = el.scrollHeight;
    const nextHeight = Math.min(
      Math.max(scrollH, MIN_TEXTAREA_HEIGHT_PX),
      MAX_TEXTAREA_HEIGHT_PX,
    );
    el.style.height = `${nextHeight}px`;
  }, []);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width ?? el.clientWidth;
      if (Math.abs(nextWidth - lastWidth) > 1) {
        lastWidth = nextWidth;
        syncHeight();
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [syncHeight]);

  return { textareaRef };
}
