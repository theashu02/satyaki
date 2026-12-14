"use client";

import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

const MIN_TEXTAREA_HEIGHT_PX = 28;
const DEFAULT_MAX_TEXTAREA_HEIGHT_PX = 184;
const SINGLE_LINE_THRESHOLD_PX = 36;

export interface AutoResizeOptions {
  maxHeight?: number;
  onLineMetrics?: (metrics: {
    height: number;
    isOverflowingSingleLine: boolean;
  }) => void;
}

export function useAutoResizeTextarea(
  value: string,
  externalRef?: RefObject<HTMLTextAreaElement | null>,
  options?: AutoResizeOptions,
) {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = externalRef ?? internalRef;
  const maxHeight = options?.maxHeight ?? DEFAULT_MAX_TEXTAREA_HEIGHT_PX;
  const onLineMetricsRef = useRef(options?.onLineMetrics);
  useLayoutEffect(() => {
    onLineMetricsRef.current = options?.onLineMetrics;
  });

  const syncHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;

    if (!el.value) {
      el.style.height = `${MIN_TEXTAREA_HEIGHT_PX}px`;
      onLineMetricsRef.current?.({
        height: MIN_TEXTAREA_HEIGHT_PX,
        isOverflowingSingleLine: false,
      });
      return;
    }

    el.style.height = `${MIN_TEXTAREA_HEIGHT_PX}px`;
    const scrollH = el.scrollHeight;
    const nextHeight = Math.min(
      Math.max(scrollH, MIN_TEXTAREA_HEIGHT_PX),
      maxHeight,
    );
    el.style.height = `${nextHeight}px`;
    onLineMetricsRef.current?.({
      height: nextHeight,
      isOverflowingSingleLine: scrollH > SINGLE_LINE_THRESHOLD_PX,
    });
  }, [maxHeight, textareaRef]);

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
  }, [syncHeight, textareaRef]);

  return { textareaRef };
}
