"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@repo/ui/utils";
import { usePrefersReducedMotion } from "@/common/hooks/usePrefersReducedMotion";
import {
  createEndCardRenderer,
  smoothstep01,
  type CursorUniformState,
} from "./shaders/endCard";

type EndCardShaderPhase = "off" | "intro" | "edge";

interface MediaGenEndCardShaderProps {
  active?: boolean;
  reducedMotion?: boolean;
  focusTargetRef?: React.RefObject<HTMLElement | null>;
  pointerRef?: React.RefObject<CursorUniformState>;
  className?: string;
}

const DEFAULT_CURSOR_STATE: CursorUniformState = {
  uvX: 0.5,
  uvY: 0.4,
  velX: 0,
  velY: 0,
  presence: 0,
};

export const MediaGenEndCardShader = memo(function MediaGenEndCardShader({
  active = true,
  reducedMotion,
  focusTargetRef,
  pointerRef,
  className,
}: MediaGenEndCardShaderProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastFocusRef = useRef<{ x: number; y: number }>({ x: 50, y: 39.7 });
  const phaseRef = useRef<EndCardShaderPhase>("off");

  const [isMounted, setIsMounted] = useState(false);
  const [phase, setPhase] = useState<EndCardShaderPhase>("off");
  const [rendererFailed, setRendererFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const effectiveReducedMotion = usePrefersReducedMotion(reducedMotion);
  const isActiveReady = active && isMounted;

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const measureFocusOrigin = useCallback(() => {
    const host = hostRef.current;
    const target = focusTargetRef?.current;
    if (!host || !target) return;

    const hostRect = host.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    if (
      hostRect.width <= 0 ||
      hostRect.height <= 0 ||
      targetRect.width <= 0 ||
      targetRect.height <= 0
    ) {
      return;
    }

    const nextX =
      ((targetRect.left - hostRect.left + targetRect.width / 2) /
        hostRect.width) *
      100;
    const nextY =
      ((targetRect.top - hostRect.top + targetRect.height / 2) /
        hostRect.height) *
      100;

    if (
      Math.abs(nextX - lastFocusRef.current.x) >= 0.1 ||
      Math.abs(nextY - lastFocusRef.current.y) >= 0.1
    ) {
      lastFocusRef.current = { x: nextX, y: nextY };
      host.style.setProperty("--m4-focus-x", `${nextX.toFixed(2)}%`);
      host.style.setProperty("--m4-focus-y", `${nextY.toFixed(2)}%`);
    }
  }, [focusTargetRef]);

  useEffect(() => {
    let phaseTimer: ReturnType<typeof setTimeout> | undefined;

    if (isActiveReady) {
      setContextLost(false);
      setRendererFailed(false);
      measureFocusOrigin();

      if (effectiveReducedMotion) {
        setPhase("edge");
      } else if (phaseRef.current !== "edge") {
        setPhase("intro");
        phaseTimer = setTimeout(() => {
          setPhase("edge");
        }, 2400);
      }
    } else {
      phaseTimer = setTimeout(
        () => {
          setPhase("off");
          setContextLost(false);
        },
        effectiveReducedMotion ? 300 : 1800,
      );
    }

    return () => {
      if (phaseTimer !== undefined) {
        clearTimeout(phaseTimer);
      }
    };
  }, [isActiveReady, effectiveReducedMotion, measureFocusOrigin]);

  const shouldRenderCanvas = phase !== "off" && !rendererFailed && !contextLost;

  useEffect(() => {
    if (!shouldRenderCanvas) return;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const renderer = createEndCardRenderer(canvas, document);
    if (!renderer) {
      setRendererFailed(true);
      return;
    }

    let destroyed = false;
    let rafId: number | null = null;
    let widthState = 0;
    let heightState = 0;
    let isVisible = true;

    const releaseCanvasMemory = () => {
      renderer.dispose();
      canvas.width = 0;
      canvas.height = 0;
    };

    const syncSize = (): boolean => {
      const w = host.offsetWidth;
      const h = host.offsetHeight;
      if (w <= 0 || h <= 0) return false;
      if (w === widthState && h === heightState) return false;
      widthState = w;
      heightState = h;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.resize(w, h, dpr);
      return true;
    };

    const dampedCursor: CursorUniformState = { ...DEFAULT_CURSOR_STATE };

    measureFocusOrigin();
    syncSize();

    const handleContextLost = () => {
      destroyed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      setContextLost(true);
    };

    canvas.addEventListener("webglcontextlost", handleContextLost, {
      passive: true,
    });

    const resizeObserver = new ResizeObserver(() => {
      if (destroyed || renderer.isLost()) {
        if (renderer.isLost()) handleContextLost();
        return;
      }
      measureFocusOrigin();
      if (syncSize() && effectiveReducedMotion) {
        renderer.update(0, 2.5, 1, true, DEFAULT_CURSOR_STATE);
        renderer.render();
      }
    });
    resizeObserver.observe(host);

    if (effectiveReducedMotion) {
      renderer.update(0, 2.5, 1, true, DEFAULT_CURSOR_STATE);
      renderer.render();

      return () => {
        destroyed = true;
        resizeObserver.disconnect();
        canvas.removeEventListener("webglcontextlost", handleContextLost);
        releaseCanvasMemory();
      };
    }

    const startTime = performance.now();
    let lastFrameTime = startTime;
    let accumulatedTime = 0;

    const tick = (now: number) => {
      if (destroyed || renderer.isLost()) {
        if (!destroyed && renderer.isLost()) handleContextLost();
        return;
      }
      if (document.hidden || !isVisible) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      accumulatedTime += dt;

      const envelope = smoothstep01((now - startTime) / 2400);
      const target = pointerRef?.current ?? DEFAULT_CURSOR_STATE;
      const lerpFactor = Math.min(1, dt * 10);

      dampedCursor.uvX += (target.uvX - dampedCursor.uvX) * lerpFactor;
      dampedCursor.uvY += (target.uvY - dampedCursor.uvY) * lerpFactor;
      dampedCursor.velX += (target.velX - dampedCursor.velX) * lerpFactor;
      dampedCursor.velY += (target.velY - dampedCursor.velY) * lerpFactor;
      dampedCursor.presence +=
        (target.presence - dampedCursor.presence) * lerpFactor;

      target.velX *= 0.85;
      target.velY *= 0.85;

      renderer.update(dt, accumulatedTime, envelope, false, dampedCursor);
      renderer.render();

      rafId = requestAnimationFrame(tick);
    };

    const syncPlayback = () => {
      if (destroyed) return;
      if (document.hidden || !isVisible) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (rafId === null) {
        lastFrameTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isVisible = entry.isIntersecting;
              syncPlayback();
            },
            { threshold: 0.01 },
          )
        : null;
    intersectionObserver?.observe(host);

    document.addEventListener("visibilitychange", syncPlayback);
    syncPlayback();

    return () => {
      destroyed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      intersectionObserver?.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      releaseCanvasMemory();
    };
  }, [
    shouldRenderCanvas,
    effectiveReducedMotion,
    measureFocusOrigin,
    pointerRef,
  ]);

  const noRenderer = rendererFailed || contextLost;

  return (
    <span
      ref={hostRef}
      aria-hidden="true"
      data-phase={phase}
      style={
        {
          "--m4-focus-x": "50%",
          "--m4-focus-y": "39.7%",
        } as React.CSSProperties
      }
      className={cn(
        "media-gen-end-card-shader",
        isActiveReady && "is-active",
        effectiveReducedMotion && "is-reduced-motion",
        noRenderer && "is-no-renderer",
        className,
      )}
    >
      <span className="media-gen-end-card-orbit">
        {shouldRenderCanvas ? (
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 size-full"
          />
        ) : null}
      </span>
    </span>
  );
});
