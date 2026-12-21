"use client";

import { memo, useEffect, useRef, type ReactNode } from "react";
import { cn } from "@repo/ui/utils";

const SWEEP_DURATION_MS = 1000;
const SWEEP_CADENCE_MS = 3000;
const INITIAL_IDLE_DELAY_MS = 600;

interface CadencedShimmerTextProps {
  children: ReactNode;
  active?: boolean;
  startWithSweep?: boolean;
  className?: string;
}

/**
 * ChatGPT-style cadenced shimmer text: triggers a 1s GPU-composited masked
 * highlight sweep every 3s, pausing automatically when hidden, off-screen, or
 * when prefers-reduced-motion is enabled.
 */
export const CadencedShimmerText = memo(function CadencedShimmerText({
  children,
  active = true,
  startWithSweep = false,
  className,
}: CadencedShimmerTextProps) {
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!active || !el) return;

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    let sweepEndTimer: number | undefined;
    let nextCadenceTimer: number | undefined;
    let sweepStartRaf: number | undefined;
    let isVisible = false;
    let isRunning = false;

    const clearSweepEnd = () => {
      if (sweepEndTimer !== undefined) {
        window.clearTimeout(sweepEndTimer);
        sweepEndTimer = undefined;
      }
      if (sweepStartRaf !== undefined) {
        window.cancelAnimationFrame(sweepStartRaf);
        sweepStartRaf = undefined;
      }
    };

    const stopCadence = () => {
      isRunning = false;
      clearSweepEnd();
      if (nextCadenceTimer !== undefined) {
        window.clearTimeout(nextCadenceTimer);
        nextCadenceTimer = undefined;
      }
      el.classList.remove("is-sweeping");
    };

    const runSweep = () => {
      clearSweepEnd();
      el.classList.remove("is-sweeping");
      // Schedule class re-addition on the next frame to restart CSS animation
      // without forcing a synchronous layout reflow.
      sweepStartRaf = window.requestAnimationFrame(() => {
        sweepStartRaf = undefined;
        el.classList.add("is-sweeping");
        sweepEndTimer = window.setTimeout(() => {
          el.classList.remove("is-sweeping");
          sweepEndTimer = undefined;
        }, SWEEP_DURATION_MS);
      });

      nextCadenceTimer = window.setTimeout(runSweep, SWEEP_CADENCE_MS);
    };

    const syncRunningState = () => {
      const reducedMotion = Boolean(motionQuery?.matches);
      const shouldRun = isVisible && !document.hidden && !reducedMotion;
      if (shouldRun === isRunning) return;

      if (!shouldRun) {
        stopCadence();
        return;
      }

      isRunning = true;
      if (startWithSweep) {
        runSweep();
      } else {
        nextCadenceTimer = window.setTimeout(runSweep, INITIAL_IDLE_DELAY_MS);
      }
    };

    const rect = el.getBoundingClientRect();
    isVisible =
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth;
    syncRunningState();

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isVisible = entry.isIntersecting;
          syncRunningState();
        },
        { threshold: 0 },
      );
      observer.observe(el);
    }

    const onVisibilityChange = () => syncRunningState();
    const onMotionChange = () => syncRunningState();

    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery?.addEventListener("change", onMotionChange);

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery?.removeEventListener("change", onMotionChange);
      stopCadence();
    };
  }, [active, startWithSweep]);

  if (!active) {
    return (
      <span className={cn("satyaki-shimmer", className)}>{children}</span>
    );
  }

  return (
    <span ref={rootRef} className={cn("satyaki-shimmer", className)}>
      {children}
      <span aria-hidden="true" className="satyaki-shimmer-sweep">
        <span className="satyaki-shimmer-highlight">{children}</span>
      </span>
    </span>
  );
});
