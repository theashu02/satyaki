"use client";

import { EndCardCanvas2DRenderer } from "./canvas2dRenderer";
import { getOrCreateSourceCanvas } from "./sourceGradientCanvas";
import type { EndCardRenderer } from "./types";
import { tryCreateHardwareWebGL2 } from "./webgl2Capabilities";
import { EndCardWebGL2Renderer } from "./webgl2Renderer";

export { smoothstep01 } from "./constants";
export type { CursorUniformState, EndCardRenderer } from "./types";

export function createEndCardRenderer(
  canvas: HTMLCanvasElement,
  doc: Document,
): EndCardRenderer | null {
  const sourceCanvas = getOrCreateSourceCanvas(doc);
  if (!sourceCanvas) return null;

  const gl = tryCreateHardwareWebGL2(canvas, doc);
  if (gl) {
    try {
      return new EndCardWebGL2Renderer(canvas, gl, sourceCanvas);
    } catch {
      return null;
    }
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return new EndCardCanvas2DRenderer(canvas, ctx, sourceCanvas);
}
