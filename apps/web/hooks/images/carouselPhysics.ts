export interface CarouselScrollProgress {
  scrollPosition: number;
  leftIndex: number;
  rightIndex: number;
  weight: number;
  centeredIndex: number;
}

export interface DragVelocitySample {
  time: number;
  x: number;
}

export const DRAG_THRESHOLD_PX = 5;
export const GLIDE_DURATION_MS = 460;
export const WHEEL_SETTLE_MS = 140;

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

export function measureTrackStepWidth(
  content: HTMLDivElement | null,
  fallbackStepWidth: number,
): number {
  if (!content) return fallbackStepWidth;

  const cards = content.children;
  if (cards.length >= 2) {
    const first = cards[0] as HTMLElement;
    const second = cards[1] as HTMLElement;
    const delta = second.offsetLeft - first.offsetLeft;
    if (delta > 0) {
      return delta;
    }
  }

  if (cards.length >= 1) {
    const first = cards[0] as HTMLElement;
    const cs = getComputedStyle(content);
    const gap = Number.parseFloat(cs.columnGap || cs.gap || "24") || 24;
    const width = first.offsetWidth + gap;
    if (width > 0) {
      return width;
    }
  }

  return fallbackStepWidth;
}

export function computeWheelTargetIndex(params: {
  scrollLeft: number;
  step: number;
  wheelAnchorIndex: number | null;
}): number {
  const currentCards = params.step > 0 ? params.scrollLeft / params.step : 0;
  const rounded = Math.round(currentCards);
  const anchor = params.wheelAnchorIndex ?? rounded;

  const deltaCards = currentCards - anchor;
  if (Math.abs(deltaCards) >= 0.22 && rounded === anchor) {
    return anchor + Math.sign(deltaCards);
  }
  return rounded;
}

export function computeDragFlingCards(
  samples: readonly DragVelocitySample[],
  step: number,
): number {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last || last.time <= first.time) return 0;

  const velocity = (last.x - first.x) / (last.time - first.time);
  if (Math.abs(velocity) <= 0.35) return 0;

  return Math.max(-1.2, Math.min(1.2, (-velocity * 180) / step));
}
