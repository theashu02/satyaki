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
  FileText,
  Globe,
  HardDrive,
  Mail,
  MapPin,
  PlayCircle,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import { useDismissable } from "@/hooks/useDismissable";
import type { GeminiMentionOption } from "@/types/gemini";
import { renderProviderIcon } from "../chat/mcpToolCard";

const VIEWPORT_EDGE_PADDING = 12;
const POPOVER_OFFSET = 8;
const POPOVER_CHROME_HEIGHT = 46;
const ESTIMATED_ROW_HEIGHT = 40;
const MIN_LIST_HEIGHT = 120;
const MAX_LIST_HEIGHT = 336;

export interface AnchorRectLike {
  left: number;
  top: number;
  bottom: number;
  width: number;
}

export interface MentionsPopoverLayout {
  placement: "up" | "down";
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxListHeight: number;
  isOverflowing: boolean;
}

/**
 * Computes viewport-clamped placement and max list height for the `@` mentions
 * popover so it aligns flush with the composer container and never clips off-screen.
 */
export function computeMentionsPopoverLayout(params: {
  anchorRect: AnchorRectLike;
  viewportWidth: number;
  viewportHeight: number;
  itemCount: number;
  preferredPlacement: "up" | "down";
}): MentionsPopoverLayout {
  const {
    anchorRect,
    viewportWidth,
    viewportHeight,
    itemCount,
    preferredPlacement,
  } = params;

  const spaceBelow = Math.max(
    0,
    viewportHeight - anchorRect.bottom - POPOVER_OFFSET - VIEWPORT_EDGE_PADDING,
  );
  const spaceAbove = Math.max(
    0,
    anchorRect.top - POPOVER_OFFSET - VIEWPORT_EDGE_PADDING,
  );

  // Pick whichever side has more viewport room; break near-ties with preferredPlacement.
  const placement: "up" | "down" =
    Math.abs(spaceBelow - spaceAbove) <= 24
      ? preferredPlacement
      : spaceBelow > spaceAbove
        ? "down"
        : "up";

  const availableSpace = placement === "down" ? spaceBelow : spaceAbove;
  const maxListHeight = Math.max(
    MIN_LIST_HEIGHT,
    Math.min(MAX_LIST_HEIGHT, availableSpace - POPOVER_CHROME_HEIGHT),
  );
  const contentHeight = itemCount * ESTIMATED_ROW_HEIGHT;

  const clampedWidth = Math.max(
    240,
    Math.min(anchorRect.width, viewportWidth - VIEWPORT_EDGE_PADDING * 2),
  );
  const clampedLeft = Math.max(
    VIEWPORT_EDGE_PADDING,
    Math.min(
      anchorRect.left,
      viewportWidth - clampedWidth - VIEWPORT_EDGE_PADDING,
    ),
  );

  return {
    placement,
    left: clampedLeft,
    width: clampedWidth,
    ...(placement === "down"
      ? { top: anchorRect.bottom + POPOVER_OFFSET }
      : { bottom: viewportHeight - anchorRect.top + POPOVER_OFFSET }),
    maxListHeight,
    isOverflowing: contentHeight > maxListHeight,
  };
}

function renderMentionIcon(item: GeminiMentionOption): ReactNode {
  if (item.providerId) {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center text-gemini-accent">
        {renderProviderIcon(item.providerId, "size-4")}
      </span>
    );
  }
  if (item.toolId === "web-search") {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center text-gemini-brand-blue">
        <Globe className="size-4" />
      </span>
    );
  }
  if (item.toolId === "pdf") {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center text-gemini-brand-red">
        <FileText className="size-4" />
      </span>
    );
  }
  if (item.toolId === "canvas") {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center text-gemini-brand-purple">
        <Code2 className="size-4" />
      </span>
    );
  }
  switch (item.id) {
    case "google-drive":
      return (
        <span className="flex size-5 shrink-0 items-center justify-center text-gemini-brand-green">
          <HardDrive className="size-4" />
        </span>
      );
    case "gmail":
      return (
        <span className="flex size-5 shrink-0 items-center justify-center text-gemini-brand-red">
          <Mail className="size-4" />
        </span>
      );
    case "youtube":
      return (
        <span className="flex size-5 shrink-0 items-center justify-center text-gemini-brand-rose">
          <PlayCircle className="size-4" />
        </span>
      );
    case "google-maps":
      return (
        <span className="flex size-5 shrink-0 items-center justify-center text-gemini-brand-cyan">
          <MapPin className="size-4" />
        </span>
      );
    default:
      return (
        <span className="flex size-5 shrink-0 items-center justify-center text-gemini-text-muted">
          <AtSign className="size-4" />
        </span>
      );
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
      className={cn(
        "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-100 motion-reduce:transition-none",
        highlighted
          ? "bg-gemini-surface-hover text-gemini-text"
          : "text-gemini-text hover:bg-gemini-surface-hover/70",
      )}
    >
      {renderMentionIcon(item)}
      <span className="flex min-w-0 flex-1 items-baseline gap-2.5">
        <span className="shrink-0 text-[13.5px] font-medium text-gemini-text">
          {item.label}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-gemini-text-subtle">
          {item.description}
        </span>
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
      className="fixed z-50 overflow-hidden rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated/98 p-2 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.48)] backdrop-blur-xl ring-1 ring-foreground/4"
    >
      <div className="px-3 pb-1.5 pt-1 text-xs font-medium text-gemini-text-subtle">
        Connectors
      </div>

      <div className="relative">
        <div
          style={{ maxHeight: layout.maxListHeight }}
          className="no-scrollbar space-y-0.5 overflow-y-auto"
        >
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

        {layout.isOverflowing ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-gemini-surface-elevated via-gemini-surface-elevated/70 to-transparent"
          />
        ) : null}
      </div>
    </div>,
    document.body,
  );
});
