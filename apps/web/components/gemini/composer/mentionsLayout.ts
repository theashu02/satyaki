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
