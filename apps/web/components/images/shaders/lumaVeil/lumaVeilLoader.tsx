"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { cn } from "@repo/ui/utils";
import { createSparkleField, drawCanvas2DFrame } from "./canvas2dRenderer";
import {
  applyFeatheredMask,
  buildFeatheredMaskStyle,
  DEFAULT_CORNER_PX,
} from "./featherMask";
import { readThemePalette } from "./palette";
import type { LumaVeilLoaderProps, LumaVeilPhase } from "./types";
import { createWebGLRenderer } from "./webglRenderer";

export const LumaVeilLoader = memo(function LumaVeilLoader({
  phase = "loading",
  feathered = true,
  className,
}: LumaVeilLoaderProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<LumaVeilPhase>(phase);
  const featheredRef = useRef<boolean>(feathered);
  const syncPlaybackRef = useRef<(() => void) | null>(null);
  const syncMaskRef = useRef<(() => void) | null>(null);

  const baseMaskStyle = useMemo(
    () => (feathered ? buildFeatheredMaskStyle(DEFAULT_CORNER_PX) : undefined),
    [feathered],
  );

  useEffect(() => {
    phaseRef.current = phase;
    syncPlaybackRef.current?.();
  }, [phase]);

  useEffect(() => {
    featheredRef.current = feathered;
    syncMaskRef.current?.();
  }, [feathered]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const webgl = createWebGLRenderer(canvas);
    const ctx2d = webgl ? null : canvas.getContext("2d");
    if (!webgl && !ctx2d) return;

    const sparkles = createSparkleField();
    let palette = readThemePalette();
    let cssWidth = host.clientWidth;
    let cssHeight = host.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId: number | null = null;
    let isVisible = true;
    let isDocumentHidden = document.hidden;
    let revealAmount = phaseRef.current === "revealing" ? 1 : 0;

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let prefersReducedMotion = reducedMotionQuery.matches;

    const syncMask = () => {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      const cornerPx = Math.min(
        DEFAULT_CORNER_PX,
        Math.max(28, Math.round(Math.min(cssWidth, cssHeight) * 0.22)),
      );
      applyFeatheredMask(canvas, cornerPx, featheredRef.current);
    };
    syncMaskRef.current = syncMask;

    const syncCanvasDimensions = () => {
      cssWidth = host.clientWidth;
      cssHeight = host.clientHeight;
      if (cssWidth <= 0 || cssHeight <= 0) return;

      // Cap WebGL backing store DPR to keep GPU fill-rate lightweight
      dpr = Math.min(window.devicePixelRatio || 1, webgl ? 1.5 : 2);
      const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
      const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      syncMask();
    };

    const drawFrame = (timeSec: number, advanceMotion: boolean) => {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      if (webgl) {
        webgl.render(
          canvas.width,
          canvas.height,
          timeSec,
          palette,
          revealAmount,
        );
      } else if (ctx2d) {
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawCanvas2DFrame(
          ctx2d,
          cssWidth,
          cssHeight,
          timeSec,
          palette,
          sparkles,
          revealAmount,
          advanceMotion,
        );
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const startTime = performance.now();
    let lastFrameTime = startTime;

    const tick = (now: number) => {
      rafId = null;
      if (
        !isVisible ||
        isDocumentHidden ||
        prefersReducedMotion ||
        phaseRef.current === "idle"
      ) {
        return;
      }

      const dt = Math.min(0.1, (now - lastFrameTime) / 1000);
      lastFrameTime = now;

      const targetReveal = phaseRef.current === "revealing" ? 1 : 0;
      revealAmount += (targetReveal - revealAmount) * Math.min(1, dt * 6);

      const elapsedSec = (now - startTime) / 1000;
      drawFrame(elapsedSec, true);

      rafId = window.requestAnimationFrame(tick);
    };

    const updatePlayback = () => {
      if (!isVisible || isDocumentHidden || phaseRef.current === "idle") {
        stopLoop();
        return;
      }
      if (prefersReducedMotion) {
        stopLoop();
        revealAmount = phaseRef.current === "revealing" ? 1 : 0;
        drawFrame(1.4, false);
        return;
      }
      if (rafId === null) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    syncPlaybackRef.current = updatePlayback;

    syncCanvasDimensions();
    updatePlayback();

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasDimensions();
      if (prefersReducedMotion && phaseRef.current !== "idle") {
        drawFrame(1.4, false);
      }
    });
    resizeObserver.observe(host);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        updatePlayback();
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(host);

    const themeObserver = new MutationObserver(() => {
      palette = readThemePalette();
      if (prefersReducedMotion && phaseRef.current !== "idle") {
        drawFrame(1.4, false);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const handleVisibilityChange = () => {
      isDocumentHidden = document.hidden;
      updatePlayback();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const handleMotionChange = (event: MediaQueryListEvent) => {
      prefersReducedMotion = event.matches;
      updatePlayback();
    };
    reducedMotionQuery.addEventListener("change", handleMotionChange);

    return () => {
      stopLoop();
      syncPlaybackRef.current = null;
      syncMaskRef.current = null;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      reducedMotionQuery.removeEventListener("change", handleMotionChange);
      webgl?.dispose();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-phase={phase}
      className={cn(
        "pointer-events-none relative h-full w-full select-none overflow-hidden transition-opacity duration-700 ease-out",
        phase === "loading" && "opacity-100",
        phase === "revealing" && "opacity-0",
        phase === "idle" && "opacity-0",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        style={baseMaskStyle}
        className="block h-full w-full"
      />
    </div>
  );
});
