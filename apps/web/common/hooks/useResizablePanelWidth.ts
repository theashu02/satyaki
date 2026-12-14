import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { clampSidePanelWidth } from "@/common/config/sidePanel";

export function useResizablePanelWidth(
  width: number,
  onPreviewWidthChange: (width: number) => void,
  onCommitWidthChange: (width: number) => void,
) {
  const cleanupRef = useRef<((flushPending?: boolean) => void) | null>(null);

  useEffect(
    () => () => {
      cleanupRef.current?.(false);
      cleanupRef.current = null;
    },
    [],
  );

  return useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || !event.isPrimary) return;

      event.preventDefault();
      const startX = event.clientX;
      const pointerId = event.pointerId;

      cleanupRef.current?.();

      const previousCursor = document.body.style.cursor;
      const previousUserSelect = document.body.style.userSelect;
      let latestClientX = startX;
      let latestWidth = width;
      let hasWidthChanged = false;
      let animationFrameId: number | null = null;

      const previewLatestWidth = () => {
        animationFrameId = null;
        latestWidth = clampSidePanelWidth(width + startX - latestClientX);
        hasWidthChanged = latestWidth !== width;
        onPreviewWidthChange(latestWidth);
      };

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        latestClientX = moveEvent.clientX;

        if (animationFrameId === null) {
          animationFrameId = window.requestAnimationFrame(previewLatestWidth);
        }
      };

      const cleanup = (flushPending = true) => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onPointerEnd);
        window.removeEventListener("pointercancel", onPointerEnd);
        window.removeEventListener("blur", onWindowBlur);

        if (cleanupRef.current === cleanup) {
          cleanupRef.current = null;
        }

        if (animationFrameId !== null) {
          window.cancelAnimationFrame(animationFrameId);
          animationFrameId = null;
          if (flushPending) {
            previewLatestWidth();
          }
        }

        document.body.style.cursor = previousCursor;
        document.body.style.userSelect = previousUserSelect;
        if (flushPending && hasWidthChanged) {
          onCommitWidthChange(latestWidth);
        }
      };

      const onPointerEnd = (endEvent: PointerEvent) => {
        if (endEvent.pointerId === pointerId) cleanup();
      };
      const onWindowBlur = () => cleanup();

      cleanupRef.current = cleanup;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerup", onPointerEnd);
      window.addEventListener("pointercancel", onPointerEnd);
      window.addEventListener("blur", onWindowBlur, { once: true });
    },
    [onCommitWidthChange, onPreviewWidthChange, width],
  );
}
