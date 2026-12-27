"use client";

import { memo, useCallback } from "react";
import { cn } from "@repo/ui/utils";
import { useEndCardShader } from "@/hooks/imageHooks/useEndCardShader";
import { MEDIA_GEN_END_CARD_SHADER_STYLES } from "@/css/images.styles";
import type { CursorUniformState } from "../shaders/endCard";

interface MediaGenEndCardShaderProps {
  active?: boolean;
  reducedMotion?: boolean;
  focusTargetRef?: React.RefObject<HTMLElement | null>;
  pointerRef?: React.RefObject<CursorUniformState>;
  className?: string;
}

export const MediaGenEndCardShader = memo(function MediaGenEndCardShader({
  active = true,
  reducedMotion,
  focusTargetRef,
  pointerRef,
  className,
}: MediaGenEndCardShaderProps) {
  const {
    hostRef,
    canvasRef,
    phase,
    isActiveReady,
    effectiveReducedMotion,
    noRenderer,
    shouldRenderCanvas,
  } = useEndCardShader({ active, reducedMotion, focusTargetRef, pointerRef });

  const setRef = useCallback(
    (node: HTMLSpanElement | null) => {
      hostRef.current = node;
    },
    [hostRef],
  );

  return (
    <span
      ref={setRef}
      data-phase={phase}
      style={{ "--m4-focus-x": "50%", "--m4-focus-y": "39.7%" } as React.CSSProperties}
      className={cn(
        MEDIA_GEN_END_CARD_SHADER_STYLES.root,
        isActiveReady && MEDIA_GEN_END_CARD_SHADER_STYLES.active,
        effectiveReducedMotion && MEDIA_GEN_END_CARD_SHADER_STYLES.reducedMotion,
        noRenderer && MEDIA_GEN_END_CARD_SHADER_STYLES.noRenderer,
        className,
      )}
    >
      <span className={MEDIA_GEN_END_CARD_SHADER_STYLES.orbit}>
        {shouldRenderCanvas ? (
          <canvas ref={canvasRef} className={MEDIA_GEN_END_CARD_SHADER_STYLES.canvas} />
        ) : null}
      </span>
    </span>
  );
});
