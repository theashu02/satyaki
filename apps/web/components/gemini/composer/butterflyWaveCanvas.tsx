"use client";

import { memo, useEffect, useRef } from "react";
import { cn } from "@repo/ui/utils";
import {
  computeButterflyBarHeight,
  type SpeechLevelListener,
} from "@/hooks/speech/dictationAudioLevel";

export interface ButterflyWaveCanvasProps {
  subscribeSpeechLevel: (listener: SpeechLevelListener) => () => void;
  barWidth?: number;
  barSpacing?: number;
  minBarHeight?: number;
  horizontalInset?: number;
  className?: string;
}

const WAVE_SHIFT_INTERVAL_MS = 30;
const BAR_SMOOTHING = 0.25;

function drawRoundedBar(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  barWidth: number,
  barHeight: number,
  color: string,
) {
  ctx.fillStyle = color;
  const x = centerX - barWidth / 2;
  const y = centerY - barHeight / 2;
  const radius = Math.min(barWidth / 2, barHeight / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + barWidth, y, x + barWidth, y + barHeight, radius);
  ctx.arcTo(x + barWidth, y + barHeight, x, y + barHeight, radius);
  ctx.arcTo(x, y + barHeight, x, y, radius);
  ctx.arcTo(x, y, x + barWidth, y, radius);
  ctx.closePath();
  ctx.fill();
}

export const ButterflyWaveCanvas = memo(function ButterflyWaveCanvas({
  subscribeSpeechLevel,
  barWidth = 1,
  barSpacing = 6,
  minBarHeight = 4,
  horizontalInset = 24,
  className,
}: ButterflyWaveCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionPreference =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = Boolean(motionPreference && motionPreference.matches);

    let cssWidth = 0;
    let cssHeight = 24;
    let halfBarCount = 6;
    let centerHistory: number[] = Array(halfBarCount + 1).fill(minBarHeight);
    let currentHeights: number[] = Array(halfBarCount * 2 + 1).fill(minBarHeight);
    let latestRawLevel = 0;
    let lastShiftAt = 0;
    let rafId: number | null = null;
    let waveColor = "#1f1f1f";

    const resolveWaveColor = () => {
      const resolved = getComputedStyle(canvas)
        .getPropertyValue("--gemini-butterfly-wave-color")
        .trim();
      waveColor = resolved || getComputedStyle(container).color || "#1f1f1f";
    };

    const resize = (rectWidth: number, rectHeight: number) => {
      const inset = rectWidth < 360 ? Math.min(12, horizontalInset) : horizontalInset;
      const nextWidth = Math.max(barWidth * 3, Math.floor(rectWidth - inset * 2));
      const nextHeight = Math.max(16, Math.round(rectHeight || 24));
      const dpr = window.devicePixelRatio || 1;
      const backingWidth = Math.round(nextWidth * dpr);
      const backingHeight = Math.round(nextHeight * dpr);

      if (
        cssWidth === nextWidth &&
        cssHeight === nextHeight &&
        canvas.width === backingWidth &&
        canvas.height === backingHeight
      ) {
        return;
      }

      cssWidth = nextWidth;
      cssHeight = nextHeight;
      canvas.width = backingWidth;
      canvas.height = backingHeight;
      canvas.style.width = `${nextWidth}px`;
      canvas.style.height = `${nextHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      halfBarCount = Math.max(3, Math.floor(cssWidth / 2 / (barWidth + barSpacing)));
      centerHistory = Array(halfBarCount + 1).fill(minBarHeight);
      currentHeights = Array(halfBarCount * 2 + 1).fill(minBarHeight);
    };

    resolveWaveColor();
    resize(container.clientWidth || 240, container.clientHeight || 24);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          resize(entry.contentRect.width, entry.contentRect.height);
        }
        requestRender();
      });
      resizeObserver.observe(container);
    }

    // Track dark/light theme switches cleanly so bar color updates immediately
    let themeObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined") {
      themeObserver = new MutationObserver(() => {
        resolveWaveColor();
        requestRender();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    const unsubscribe = subscribeSpeechLevel((sample) => {
      latestRawLevel = sample.rawLevel;
    });

    const render = (now: number) => {
      rafId = null;
      if (now - lastShiftAt >= WAVE_SHIFT_INTERVAL_MS) {
        const nextBarHeight = reducedMotion
          ? minBarHeight
          : computeButterflyBarHeight(minBarHeight, cssHeight, latestRawLevel);
        centerHistory.unshift(nextBarHeight);
        if (centerHistory.length > halfBarCount + 1) {
          centerHistory.pop();
        }
        lastShiftAt = now;
      }

      ctx.clearRect(0, 0, cssWidth, cssHeight);
      const midY = cssHeight / 2;
      const totalBars = halfBarCount * 2 + 1;
      const totalSpan = totalBars * barWidth + (totalBars - 1) * barSpacing;
      const startX = (cssWidth - totalSpan) / 2 + barWidth / 2;

      for (let i = 0; i < totalBars; i += 1) {
        const distFromCenter = Math.abs(i - halfBarCount);
        const wingTaper = 1 - distFromCenter / (halfBarCount + 1);
        const target = Math.max(
          minBarHeight,
          (centerHistory[distFromCenter] ?? minBarHeight) * wingTaper,
        );
        const prev = currentHeights[i] ?? minBarHeight;
        currentHeights[i] = reducedMotion ? minBarHeight : prev + (target - prev) * BAR_SMOOTHING;

        drawRoundedBar(
          ctx,
          startX + i * (barWidth + barSpacing),
          midY,
          barWidth,
          currentHeights[i] ?? minBarHeight,
          waveColor,
        );
      }

      if (!reducedMotion) rafId = requestAnimationFrame(render);
    };

    const requestRender = () => {
      if (rafId === null) rafId = requestAnimationFrame(render);
    };
    const handleMotionChange = () => {
      reducedMotion = Boolean(motionPreference && motionPreference.matches);
      requestRender();
    };
    if (motionPreference) motionPreference.addEventListener("change", handleMotionChange);
    requestRender();

    return () => {
      unsubscribe();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      resizeObserver?.disconnect();
      themeObserver?.disconnect();
      if (motionPreference) motionPreference.removeEventListener("change", handleMotionChange);
    };
  }, [barSpacing, barWidth, horizontalInset, minBarHeight, subscribeSpeechLevel]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "gemini-butterfly-wave flex h-6 w-full items-center justify-center overflow-hidden",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        className="block"
      />
    </div>
  );
});
