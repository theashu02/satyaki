"use client";

import { useCallback, useRef, type TouchEvent } from "react";

const SWIPE_MIN_DISTANCE_PX = 48;
const SWIPE_HORIZONTAL_RATIO = 1.4;

export function useHorizontalSwipe(params: {
  enabled: boolean;
  onSwipe: (direction: 1 | -1) => void;
}) {
  const { enabled, onSwipe } = params;
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = useCallback(
    (event: TouchEvent<HTMLElement>) => {
      if (!enabled || event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (!touch) return;
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    },
    [enabled],
  );

  const onTouchEnd = useCallback(
    (event: TouchEvent<HTMLElement>) => {
      if (!enabled || !touchStartRef.current) return;
      const touch = event.changedTouches[0];
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!touch) return;

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (
        Math.abs(dx) > SWIPE_MIN_DISTANCE_PX &&
        Math.abs(dx) > Math.abs(dy) * SWIPE_HORIZONTAL_RATIO
      ) {
        onSwipe(dx < 0 ? 1 : -1);
      }
    },
    [enabled, onSwipe],
  );

  return { onTouchStart, onTouchEnd };
}
