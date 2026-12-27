"use client";

import {
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  AtSign,
  Code2,
  Globe,
  GraduationCap,
  HardDrive,
  Mail,
  MapPin,
  PlayCircle,
  Terminal,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import type { GeminiMentionOption } from "@/common";
import { useDismissable } from "@/hooks";
import { renderProviderIcon } from "../shared/mcpProviderIcon";
import { MENTIONS_POPOVER_STYLES as s } from "@/css/composer.styles";
import {
  computeMentionsPopoverLayout,
  type AnchorRectLike,
  type MentionsPopoverLayout,
} from "@/common/utils/mentionsLayout";

export { computeMentionsPopoverLayout };
export type { AnchorRectLike, MentionsPopoverLayout };

function renderMentionIcon(item: GeminiMentionOption): ReactNode {
  const wrap = (colorClass: string, icon: ReactNode) => (
    <span className={cn(s.iconBase, colorClass)}>{icon}</span>
  );
  if (item.providerId) {
    return wrap(s.iconAccent, renderProviderIcon(item.providerId, s.iconSize));
  }
  if (item.toolId === "research-paper" || item.id === "research-paper") {
    return wrap(s.iconAccent, <GraduationCap className={s.iconSize} />);
  }
  if (item.toolId === "developer-search" || item.id === "developer-search") {
    return wrap(s.iconAccent, <Terminal className={s.iconSize} />);
  }
  if (item.toolId === "web-search") {
    return wrap(s.iconBlue, <Globe className={s.iconSize} />);
  }
  if (item.toolId === "canvas") {
    return wrap(s.iconPurple, <Code2 className={s.iconSize} />);
  }
  switch (item.id) {
    case "google-drive":
      return wrap(s.iconGreen, <HardDrive className={s.iconSize} />);
    case "gmail":
      return wrap(s.iconRed, <Mail className={s.iconSize} />);
    case "youtube":
      return wrap(s.iconRose, <PlayCircle className={s.iconSize} />);
    case "google-maps":
      return wrap(s.iconCyan, <MapPin className={s.iconSize} />);
    default:
      return wrap(s.iconMuted, <AtSign className={s.iconSize} />);
  }
}

interface MentionOptionRowProps {
  item: GeminiMentionOption;
  index: number;
  highlighted: boolean;
  onHighlight: (index: number) => void;
  onSelect: (item: GeminiMentionOption) => void;
}

const MentionOptionRow = memo(function MentionOptionRow({
  item,
  index,
  highlighted,
  onHighlight,
  onSelect,
}: MentionOptionRowProps) {
  const rowRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (highlighted) {
      rowRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [highlighted]);

  return (
    <button
      ref={rowRef}
      type="button"
      role="option"
      aria-selected={highlighted}
      onMouseDown={(event) => {
        // Keep focus inside the composer textarea so dismissal doesn't race selection.
        event.preventDefault();
      }}
      onMouseEnter={() => onHighlight(index)}
      onClick={() => onSelect(item)}
      className={cn(s.rowBase, highlighted ? s.rowActive : s.rowIdle)}
    >
      {renderMentionIcon(item)}
      <span className={s.rowText}>
        <span className={s.rowLabel}>{item.label}</span>
        <span className={s.rowDesc}>{item.description}</span>
      </span>
    </button>
  );
});

interface MentionsPopoverProps {
  items: GeminiMentionOption[];
  anchorRef: RefObject<HTMLDivElement | null>;
  placement: "up" | "down";
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (item: GeminiMentionOption) => void;
  onDismiss: () => void;
}

export const MentionsPopover = memo(function MentionsPopover({
  items,
  anchorRef,
  placement,
  activeIndex,
  onActiveIndexChange,
  onSelect,
  onDismiss,
}: MentionsPopoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<MentionsPopoverLayout | null>(null);

  useDismissable(containerRef, items.length > 0, onDismiss);

  useEffect(() => {
    if (items.length === 0) return;
    const anchorEl = anchorRef.current;
    if (!anchorEl) return;

    let rafId: number | null = null;

    const updateLayout = () => {
      rafId = null;
      const rect = anchorEl.getBoundingClientRect();
      setLayout(
        computeMentionsPopoverLayout({
          anchorRect: rect,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          itemCount: items.length,
          preferredPlacement: placement,
        }),
      );
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateLayout);
    };

    const observer = new ResizeObserver(scheduleUpdate);
    observer.observe(anchorEl);
    scheduleUpdate();

    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("scroll", scheduleUpdate, {
      passive: true,
      capture: true,
    });

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("scroll", scheduleUpdate, true);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [anchorRef, items.length, placement]);

  if (items.length === 0 || !layout || typeof document === "undefined") {
    return null;
  }

  const clampedActiveIndex = Math.min(
    Math.max(0, activeIndex),
    items.length - 1,
  );

  const style: CSSProperties = {
    left: layout.left,
    width: layout.width,
    ...(layout.top !== undefined ? { top: layout.top } : {}),
    ...(layout.bottom !== undefined ? { bottom: layout.bottom } : {}),
  };

  return createPortal(
    <div
      ref={containerRef}
      role="listbox"
      aria-label="Connectors"
      style={style}
      className={s.container}
    >
      <div className={s.heading}>Connectors</div>

      <div className={s.listWrap}>
        <div style={{ maxHeight: layout.maxListHeight }} className={s.list}>
          {items.map((item, idx) => (
            <MentionOptionRow
              key={item.id}
              item={item}
              index={idx}
              highlighted={idx === clampedActiveIndex}
              onHighlight={onActiveIndexChange}
              onSelect={onSelect}
            />
          ))}
        </div>

        {layout.isOverflowing ? <div aria-hidden="true" className={s.overflowFade} /> : null}
      </div>
    </div>,
    document.body,
  );
});
