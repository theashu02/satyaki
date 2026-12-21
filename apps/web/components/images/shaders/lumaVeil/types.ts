export type LumaVeilPhase = "loading" | "revealing" | "idle";

export interface LumaVeilLoaderProps {
  phase?: LumaVeilPhase;
  feathered?: boolean;
  className?: string;
}

export type RgbTuple = readonly [number, number, number];

export interface VeilPalette {
  isDark: boolean;
  baseHex: string;
  baseRgb: RgbTuple;
  cloudsRgb: readonly [RgbTuple, RgbTuple, RgbTuple, RgbTuple];
  cloudsRgba: readonly [string, string, string, string];
  cloudsMidRgba: readonly [string, string, string, string];
  sheenRgba: string;
  sparkleRgba: string;
}

export interface SparkleNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  speed: number;
}

export interface WebGLRendererHandle {
  render: (
    pixelWidth: number,
    pixelHeight: number,
    timeSec: number,
    palette: VeilPalette,
    revealAmount: number,
  ) => void;
  dispose: () => void;
}
