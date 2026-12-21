"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  computeDragFlingCards,
  computeWheelTargetIndex,
  DRAG_THRESHOLD_PX,
  easeOutCubic,
  GLIDE_DURATION_MS,
  measureTrackStepWidth,
  WHEEL_SETTLE_MS,
  type CarouselScrollProgress,
  type DragVelocitySample,
} from "./carouselPhysics";

export type { CarouselScrollProgress };

interface UseCarouselMomentumOptions {
  itemCount: number;
  onScrollProgress?: (progress: CarouselScrollProgress) => void;
  onCenteredIndexChange?: (index: number) => void;
}

export function useCarouselMomentum({
  itemCount,
  onScrollProgress,
  onCenteredIndexChange,
}: UseCarouselMomentumOptions) {
  const trackRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [centeredIndex, setCenteredIndex] = useState(0);
  const stepWidthRef = useRef(312);
  const lastCenteredRef = useRef(0);
  const scrollRafRef = useRef<number | null>(null);
  const glideRafRef = useRef<number | null>(null);
  const clickResetRafRef = useRef<number | null>(null);
  const wheelSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);

  const onScrollProgressRef = useRef(onScrollProgress);
  const onCenteredIndexChangeRef = useRef(onCenteredIndexChange);

  useEffect(() => {
    onScrollProgressRef.current = onScrollProgress;
    onCenteredIndexChangeRef.current = onCenteredIndexChange;
  }, [onScrollProgress, onCenteredIndexChange]);

  const measureStepWidth = useCallback((): number => {
    const measured = measureTrackStepWidth(
      contentRef.current,
      stepWidthRef.current,
    );
    stepWidthRef.current = measured;
    return measured;
  }, []);

  const syncFromScrollOffset = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;

    const maxIndex = Math.max(0, itemCount - 1);
    // Use cached step width updated on mount, itemCount changes, and ResizeObserver
    // so scroll/glide rAF frames never trigger forced synchronous layout reads.
    const step =
      stepWidthRef.current > 0 ? stepWidthRef.current : measureStepWidth();
    const rawPos = step > 0 ? track.scrollLeft / step : 0;
    const clampedPos = Math.min(maxIndex, Math.max(0, rawPos));

    track.style.setProperty("--scroll-position", clampedPos.toFixed(4));

    const leftIndex = Math.min(maxIndex, Math.floor(clampedPos));
    const rightIndex = Math.min(maxIndex, leftIndex + 1);
    const weight = leftIndex === rightIndex ? 0 : clampedPos - leftIndex;
    const nextCentered = Math.min(maxIndex, Math.max(0, Math.round(clampedPos)));

    onScrollProgressRef.current?.({
      scrollPosition: clampedPos,
      leftIndex,
      rightIndex,
      weight,
      centeredIndex: nextCentered,
    });

    if (nextCentered !== lastCenteredRef.current) {
      lastCenteredRef.current = nextCentered;
      setCenteredIndex(nextCentered);
      onCenteredIndexChangeRef.current?.(nextCentered);
    }
  }, [itemCount, measureStepWidth]);

  const clearWheelSettleTimer = useCallback(() => {
    if (wheelSettleTimerRef.current !== null) {
      clearTimeout(wheelSettleTimerRef.current);
      wheelSettleTimerRef.current = null;
    }
  }, []);

  const cancelGlide = useCallback(() => {
    clearWheelSettleTimer();
    if (glideRafRef.current !== null) {
      cancelAnimationFrame(glideRafRef.current);
      glideRafRef.current = null;
    }
    const track = trackRef.current;
    if (track) {
      track.style.scrollSnapType = "";
    }
  }, [clearWheelSettleTimer]);

  const scrollToIndex = useCallback(
    (targetIndex: number, behavior: "smooth" | "instant" = "smooth") => {
      const track = trackRef.current;
      if (!track) return;

      const maxIndex = Math.max(0, itemCount - 1);
      const clampedIndex = Math.min(maxIndex, Math.max(0, targetIndex));
      const step =
        stepWidthRef.current > 0 ? stepWidthRef.current : measureStepWidth();
      const targetLeft = clampedIndex * step;

      cancelGlide();

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (behavior === "instant" || prefersReduced) {
        track.scrollLeft = targetLeft;
        syncFromScrollOffset();
        return;
      }

      const startLeft = track.scrollLeft;
      const delta = targetLeft - startLeft;
      if (Math.abs(delta) < 1) {
        track.scrollLeft = targetLeft;
        syncFromScrollOffset();
        return;
      }

      // Suspend CSS scroll-snap during scripted ease-out glide so motion stays silky
      track.style.scrollSnapType = "none";
      const startTime = performance.now();

      const stepGlide = (now: number) => {
        const elapsed = now - startTime;
        const t = elapsed / GLIDE_DURATION_MS;
        if (t >= 1) {
          track.scrollLeft = targetLeft;
          track.style.scrollSnapType = "";
          glideRafRef.current = null;
          syncFromScrollOffset();
          return;
        }
        track.scrollLeft = startLeft + delta * easeOutCubic(t);
        syncFromScrollOffset();
        glideRafRef.current = requestAnimationFrame(stepGlide);
      };

      glideRafRef.current = requestAnimationFrame(stepGlide);
    },
    [cancelGlide, itemCount, measureStepWidth, syncFromScrollOffset],
  );

  useEffect(() => {
    const track = trackRef.current;
    const content = contentRef.current;
    if (!track || !content) return;

    const controller = new AbortController();
    const { signal } = controller;

    let activePointerId: number | null = null;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartLeft = 0;
    let wheelAnchorIndex: number | null = null;
    const samples: DragVelocitySample[] = [];

    const scheduleSync = () => {
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = requestAnimationFrame(() => {
        scrollRafRef.current = null;
        syncFromScrollOffset();
      });
    };

    const handleScroll = () => {
      scheduleSync();
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      if (absX < 0.5 && absY < 0.5) return;

      // Translate vertical wheel over the carousel into smooth horizontal motion
      const rawDelta = absX > absY ? event.deltaX : event.deltaY;
      const multiplier = event.deltaMode === 1 ? 36 : 1;
      const delta = rawDelta * multiplier;

      const maxLeft = Math.max(0, track.scrollWidth - track.clientWidth);
      const atStart = track.scrollLeft <= 1 && delta < 0;
      const atEnd = track.scrollLeft >= maxLeft - 1 && delta > 0;
      if (atStart || atEnd) return;

      event.preventDefault();
      if (glideRafRef.current !== null) {
        cancelAnimationFrame(glideRafRef.current);
        glideRafRef.current = null;
      }

      const step = measureStepWidth();
      if (wheelAnchorIndex === null && step > 0) {
        wheelAnchorIndex = Math.round(track.scrollLeft / step);
      }

      // Suspend CSS scroll-snap while wheel deltas stream so small ticks glide continuously
      track.style.scrollSnapType = "none";
      track.scrollLeft = Math.min(maxLeft, Math.max(0, track.scrollLeft + delta));
      scheduleSync();

      clearWheelSettleTimer();
      wheelSettleTimerRef.current = setTimeout(() => {
        wheelSettleTimerRef.current = null;
        const settledStep = measureStepWidth();
        const anchor = wheelAnchorIndex;
        wheelAnchorIndex = null;
        const targetIndex = computeWheelTargetIndex({
          scrollLeft: track.scrollLeft,
          step: settledStep,
          wheelAnchorIndex: anchor,
        });
        scrollToIndex(targetIndex, "smooth");
      }, WHEEL_SETTLE_MS);
    };

    const pushSample = (x: number) => {
      const now = performance.now();
      samples.push({ time: now, x });
      while (samples.length > 2 && now - samples[0]!.time > 100) {
        samples.shift();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (event.button !== 0 || !event.isPrimary) return;
      wheelAnchorIndex = null;
      cancelGlide();
      activePointerId = event.pointerId;
      isDragging = false;
      suppressClickRef.current = false;
      dragStartX = event.clientX;
      dragStartLeft = track.scrollLeft;
      samples.length = 0;
      pushSample(event.clientX);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerId !== activePointerId) return;
      const dx = event.clientX - dragStartX;
      pushSample(event.clientX);

      if (!isDragging) {
        if (Math.abs(dx) <= DRAG_THRESHOLD_PX) return;
        isDragging = true;
        suppressClickRef.current = true;
        track.classList.add("is-dragging");
        try {
          track.setPointerCapture(event.pointerId);
        } catch {
          // Ignore pointer capture errors on detached nodes.
        }
      }

      track.scrollLeft = dragStartLeft - dx;
      scheduleSync();
    };

    const finishDrag = (event: PointerEvent) => {
      if (event.pointerId !== activePointerId) return;
      activePointerId = null;
      track.classList.remove("is-dragging");

      if (!isDragging) return;
      isDragging = false;

      if (track.hasPointerCapture(event.pointerId)) {
        try {
          track.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore capture release failures.
        }
      }

      const step = measureStepWidth();
      const flingCards = computeDragFlingCards(samples, step);
      const currentCards = step > 0 ? track.scrollLeft / step : 0;
      const targetIndex = Math.round(currentCards + flingCards);
      scrollToIndex(targetIndex, "smooth");

      if (clickResetRafRef.current !== null) {
        cancelAnimationFrame(clickResetRafRef.current);
      }
      clickResetRafRef.current = requestAnimationFrame(() => {
        clickResetRafRef.current = null;
        suppressClickRef.current = false;
      });
    };

    const handleClickCapture = (event: MouseEvent) => {
      if (suppressClickRef.current && event.detail !== 0) {
        suppressClickRef.current = false;
        event.preventDefault();
        event.stopPropagation();
      }
    };

    track.addEventListener("scroll", handleScroll, { passive: true, signal });
    track.addEventListener("wheel", handleWheel, { passive: false, signal });
    track.addEventListener("pointerdown", handlePointerDown, { signal });
    track.addEventListener("pointermove", handlePointerMove, { signal });
    track.addEventListener("pointerup", finishDrag, { signal });
    track.addEventListener("pointercancel", finishDrag, { signal });
    track.addEventListener("click", handleClickCapture, {
      capture: true,
      signal,
    });

    const resizeObserver = new ResizeObserver(() => {
      const prevIdx = lastCenteredRef.current;
      measureStepWidth();
      // Preserve centered card position on responsive layout changes when idle
      if (
        glideRafRef.current === null &&
        wheelSettleTimerRef.current === null &&
        !isDragging &&
        Math.abs(track.scrollLeft - prevIdx * stepWidthRef.current) > 2
      ) {
        track.scrollLeft = prevIdx * stepWidthRef.current;
      }
      syncFromScrollOffset();
    });
    resizeObserver.observe(track);
    resizeObserver.observe(content);

    // Initial layout sync (measure once before first scroll/glide frame)
    measureStepWidth();
    syncFromScrollOffset();

    return () => {
      controller.abort();
      resizeObserver.disconnect();
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      if (clickResetRafRef.current !== null) {
        cancelAnimationFrame(clickResetRafRef.current);
        clickResetRafRef.current = null;
      }
      cancelGlide();
    };
  }, [
    cancelGlide,
    clearWheelSettleTimer,
    measureStepWidth,
    scrollToIndex,
    syncFromScrollOffset,
  ]);

  return {
    trackRef,
    contentRef,
    centeredIndex,
    scrollToIndex,
    canScrollPrev: centeredIndex > 0,
    canScrollNext: centeredIndex < Math.max(0, itemCount - 1),
  };
}
