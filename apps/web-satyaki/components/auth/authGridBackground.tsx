"use client";

import {
  startTransition,
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { AUTH_BACKGROUND_STYLES } from "@/css/auth.styles";

type Direction = "right" | "left" | "down" | "up";

interface GridOffset {
  x: number;
  y: number;
  col: number;
  row: number;
}

interface GridZone {
  originTop: string;
  originLeft: string;
  offsets: readonly GridOffset[];
}

const TOP_ZONE: GridZone = {
  originTop: "-240px",
  originLeft: "0px",
  offsets: [
    { x: 0, y: 0, col: 0, row: -1 },
    { x: 240, y: 0, col: 1, row: -1 },
  ],
};

const LEFT_ZONE: GridZone = {
  originTop: "0px",
  originLeft: "-480px",
  offsets: [
    { x: 240, y: 0, col: -1, row: 0 },
    { x: 0, y: 0, col: -2, row: 0 },
    { x: 240, y: 240, col: -1, row: 1 },
    { x: 0, y: 240, col: -2, row: 1 },
  ],
};

const RIGHT_ZONE: GridZone = {
  originTop: "0px",
  originLeft: "100%",
  offsets: [
    { x: 0, y: 0, col: 2, row: 0 },
    { x: 240, y: 0, col: 3, row: 0 },
    { x: 0, y: 240, col: 2, row: 1 },
    { x: 240, y: 240, col: 3, row: 1 },
  ],
};

const BOTTOM_ZONE: GridZone = {
  originTop: "100%",
  originLeft: "0px",
  offsets: [
    { x: 0, y: 0, col: 0, row: 2 },
    { x: 240, y: 0, col: 1, row: 2 },
  ],
};

const TILE_COLORS = [
  "var(--gemini-brand-blue)",
  "var(--gemini-brand-green)",
  "var(--gemini-brand-red)",
  "var(--gemini-brand-yellow)",
  "var(--gemini-brand-purple)",
  "var(--gemini-brand-cyan)",
  "var(--gemini-brand-rose)",
] as const;

const GLIDE_DURATION_MS = 1800;

function pickRandomColor(exclude?: string): string {
  const index = Math.floor(Math.random() * TILE_COLORS.length);
  const picked = TILE_COLORS[index] ?? TILE_COLORS[0];
  if (picked !== exclude) return picked;
  return TILE_COLORS[(index + 1) % TILE_COLORS.length] ?? TILE_COLORS[0];
}

function subscribeReducedMotion(onChange: () => void) {
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function getTrailStyle(direction: Direction, active: boolean, color: string): CSSProperties {
  const scale = active ? 1 : 0;
  const base: CSSProperties = {
    backgroundColor: `color-mix(in srgb, ${color} 44%, transparent)`,
  };

  switch (direction) {
    case "right":
      return {
        ...base,
        top: 0,
        left: "-100%",
        width: "100%",
        height: "100%",
        transform: `scaleX(${scale})`,
        transformOrigin: "right",
      };
    case "left":
      return {
        ...base,
        top: 0,
        right: "-100%",
        width: "100%",
        height: "100%",
        transform: `scaleX(${scale})`,
        transformOrigin: "left",
      };
    case "down":
      return {
        ...base,
        top: "-100%",
        left: 0,
        width: "100%",
        height: "100%",
        transform: `scaleY(${scale})`,
        transformOrigin: "bottom",
      };
    case "up":
      return {
        ...base,
        bottom: "-100%",
        left: 0,
        width: "100%",
        height: "100%",
        transform: `scaleY(${scale})`,
        transformOrigin: "top",
      };
  }
}

interface TileState {
  slotIndex: number;
  visible: boolean;
  moving: boolean;
  showTrail: boolean;
  color: string;
  direction: Direction;
}

function pickNextTileMove(prev: TileState, offsets: readonly GridOffset[]): TileState {
  const current = offsets[prev.slotIndex];
  if (!current) return prev;

  const neighbors: number[] = [];
  for (let i = 0; i < offsets.length; i += 1) {
    const candidate = offsets[i];
    if (
      i !== prev.slotIndex &&
      candidate &&
      (candidate.x === current.x || candidate.y === current.y)
    ) {
      neighbors.push(i);
    }
  }

  const nextIndex = neighbors[Math.floor(Math.random() * neighbors.length)] ?? prev.slotIndex;
  const next = offsets[nextIndex];
  if (!next) return prev;

  const direction: Direction =
    next.col > current.col
      ? "right"
      : next.col < current.col
        ? "left"
        : next.row > current.row
          ? "down"
          : "up";

  return {
    slotIndex: nextIndex,
    visible: true,
    moving: true,
    showTrail: Math.random() > 0.45,
    color: pickRandomColor(prev.color),
    direction,
  };
}

function AnimatedGridTile({
  zone,
  initialIndex,
  initialColor,
  delayOffset,
  reducedMotion,
}: {
  zone: GridZone;
  initialIndex: number;
  initialColor: string;
  delayOffset: number;
  reducedMotion: boolean;
}) {
  const [tile, setTile] = useState<TileState>({
    slotIndex: initialIndex,
    visible: false,
    moving: false,
    showTrail: false,
    color: initialColor,
    direction: "right",
  });

  useEffect(() => {
    if (reducedMotion) return;

    let cancelled = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const clearAllTimers = () => {
      for (const id of timers) clearTimeout(id);
      timers.clear();
    };

    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!cancelled) fn();
      }, ms);
      timers.add(id);
    };

    const runCycle = () => {
      schedule(
        () => {
          startTransition(() => {
            setTile((prev) => ({
              ...prev,
              color: pickRandomColor(prev.color),
              visible: true,
            }));
          });

          schedule(
            () => {
              startTransition(() => {
                setTile((prev) => pickNextTileMove(prev, zone.offsets));
              });

              schedule(() => {
                startTransition(() => {
                  setTile((prev) => ({ ...prev, moving: false }));
                });
              }, GLIDE_DURATION_MS);

              schedule(
                () => {
                  startTransition(() => {
                    setTile((prev) => ({ ...prev, visible: false }));
                  });
                  runCycle();
                },
                3400 + 2600 * Math.random(),
              );
            },
            2600 + 2400 * Math.random(),
          );
        },
        1200 + delayOffset + 3600 * Math.random(),
      );
    };

    const handleVisibilityChange = () => {
      clearAllTimers();
      if (!document.hidden && !cancelled) {
        runCycle();
      }
    };

    if (!document.hidden) {
      runCycle();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      clearAllTimers();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [zone, delayOffset, reducedMotion]);

  const offset = zone.offsets[reducedMotion ? initialIndex : tile.slotIndex];
  const color = reducedMotion ? initialColor : tile.color;
  const isVisible = reducedMotion ? true : tile.visible;

  return (
    <span
      className={AUTH_BACKGROUND_STYLES.tile}
      style={{
        top: zone.originTop,
        left: zone.originLeft,
        transform: `translate3d(${offset?.x ?? 0}px, ${offset?.y ?? 0}px, 0)`,
        backgroundColor: `color-mix(in srgb, ${color} 22%, transparent)`,
        opacity: isVisible ? (reducedMotion ? 0.55 : 1) : 0,
      }}
    >
      {!reducedMotion ? (
        <span
          className={AUTH_BACKGROUND_STYLES.trail}
          style={getTrailStyle(tile.direction, tile.moving && tile.showTrail, color)}
        />
      ) : null}
    </span>
  );
}

export function AuthGridBackground() {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  return (
    <>
      <AnimatedGridTile
        zone={TOP_ZONE}
        initialIndex={0}
        initialColor={TILE_COLORS[4]}
        delayOffset={1200}
        reducedMotion={reducedMotion}
      />
      <AnimatedGridTile
        zone={LEFT_ZONE}
        initialIndex={0}
        initialColor={TILE_COLORS[1]}
        delayOffset={0}
        reducedMotion={reducedMotion}
      />
      <AnimatedGridTile
        zone={RIGHT_ZONE}
        initialIndex={1}
        initialColor={TILE_COLORS[0]}
        delayOffset={2600}
        reducedMotion={reducedMotion}
      />
      <AnimatedGridTile
        zone={BOTTOM_ZONE}
        initialIndex={1}
        initialColor={TILE_COLORS[3]}
        delayOffset={4200}
        reducedMotion={reducedMotion}
      />
    </>
  );
}
