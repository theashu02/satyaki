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
import { RESIZABLE_SIDE_PANEL_STYLES } from "@/css/shared.styles";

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
      const keyTargets: Record<string, number> = {
        ArrowLeft: previewWidth + step,
        ArrowRight: previewWidth - step,
        Home: MIN_SIDE_PANEL_WIDTH_PX,
        End: MAX_SIDE_PANEL_WIDTH_PX,
      };
      const nextWidth = keyTargets[event.key];
      if (nextWidth === undefined) return;

      event.preventDefault();
      const clamped = clampSidePanelWidth(nextWidth);
      setPreviewWidth(clamped);
      onWidthChange(clamped);
    },
    [onWidthChange, previewWidth],
  );

  useEffect(() => setPreviewWidth(width), [width]);

  return (
    <aside
      aria-label={ariaLabel}
      style={{ width: previewWidth }}
      className={RESIZABLE_SIDE_PANEL_STYLES.aside}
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
        className={RESIZABLE_SIDE_PANEL_STYLES.handle}
      >
        <span className={RESIZABLE_SIDE_PANEL_STYLES.grip} />
      </div>
      {children}
    </aside>
  );
}
