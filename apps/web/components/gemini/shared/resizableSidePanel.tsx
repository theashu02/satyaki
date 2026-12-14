"use client";

import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  clampSidePanelWidth,
  MAX_SIDE_PANEL_WIDTH_PX,
  MIN_SIDE_PANEL_WIDTH_PX,
} from "@/common/config/sidePanel";
import { useResizablePanelWidth } from "@/common/hooks/useResizablePanelWidth";

export function useIsDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const syncViewport = () => setIsDesktop(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  return isDesktop;
}

export function ResizableSidePanel({
  ariaLabel,
  resizeLabel,
  width,
  onWidthChange,
  children,
}: {
  ariaLabel: string;
  resizeLabel: string;
  width: number;
  onWidthChange: (width: number) => void;
  children: ReactNode;
}) {
  const [previewWidth, setPreviewWidth] = useState(width);
  const handleResizePointerDown = useResizablePanelWidth(
    previewWidth,
    setPreviewWidth,
    onWidthChange,
  );
  const handleResizeKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? 40 : 20;
      let nextWidth: number | null = null;

      switch (event.key) {
        case "ArrowLeft":
          nextWidth = previewWidth + step;
          break;
        case "ArrowRight":
          nextWidth = previewWidth - step;
          break;
        case "Home":
          nextWidth = MIN_SIDE_PANEL_WIDTH_PX;
          break;
        case "End":
          nextWidth = MAX_SIDE_PANEL_WIDTH_PX;
          break;
        default:
          return;
      }

      event.preventDefault();
      const nextPreviewWidth = clampSidePanelWidth(nextWidth);
      setPreviewWidth(nextPreviewWidth);
      onWidthChange(nextPreviewWidth);
    },
    [onWidthChange, previewWidth],
  );

  useEffect(() => setPreviewWidth(width), [width]);

  return (
    <aside
      aria-label={ariaLabel}
      style={{ width: previewWidth }}
      className="relative hidden h-full shrink-0 border-l border-gemini-border bg-gemini-bg lg:flex lg:flex-col"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={resizeLabel}
        aria-valuemin={MIN_SIDE_PANEL_WIDTH_PX}
        aria-valuemax={MAX_SIDE_PANEL_WIDTH_PX}
        aria-valuenow={previewWidth}
        tabIndex={0}
        onPointerDown={handleResizePointerDown}
        onKeyDown={handleResizeKeyDown}
        className="group absolute inset-y-0 -left-2 z-20 flex w-1.5 touch-none select-none cursor-col-resize items-center justify-center outline-none transition-colors hover:bg-gemini-accent/15 focus-visible:bg-gemini-accent/15 active:bg-gemini-accent/25"
      >
        <span className="h-10 w-1 rounded-full bg-gemini-border transition-colors group-hover:bg-gemini-accent group-focus-visible:bg-gemini-accent" />
      </div>
      {children}
    </aside>
  );
}
