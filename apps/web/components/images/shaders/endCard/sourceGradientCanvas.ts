const sourceCanvasCache = new WeakMap<Document, HTMLCanvasElement>();

/**
 * Generates and caches the 384x512 atmospheric linear + radial gradient map
 * sampled by both the WebGL2 contour/particle shader and the 2D fallback.
 */
export function getOrCreateSourceCanvas(
  doc: Document,
): HTMLCanvasElement | null {
  const cached = sourceCanvasCache.get(doc);
  if (cached) return cached;

  const canvas = doc.createElement("canvas");
  canvas.width = 384;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const baseGrad = ctx.createLinearGradient(0, 0, 384, 512);
  baseGrad.addColorStop(0, "rgba(14, 22, 44, 0.5)");
  baseGrad.addColorStop(0.5, "rgba(86, 112, 170, 0.5)");
  baseGrad.addColorStop(1, "rgba(214, 226, 250, 0.5)");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 384, 512);

  const paintBloom = (
    cxRatio: number,
    cyRatio: number,
    rRatio: number,
    rgb: string,
    alpha: number,
  ) => {
    const cx = cxRatio * 384;
    const cy = cyRatio * 512;
    const radius = rRatio * 384;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    grad.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 384, 512);
  };

  paintBloom(0.34, 0.32, 0.5, "226, 234, 252", 0.34);
  paintBloom(0.72, 0.7, 0.55, "10, 14, 30", 0.6);
  paintBloom(0.5, 0.5, 0.35, "120, 96, 178", 0.45);

  const imgData = ctx.getImageData(0, 0, 384, 512);
  const pixels = imgData.data;
  for (let i = 3; i < pixels.length; i += 4) {
    pixels[i] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  sourceCanvasCache.set(doc, canvas);
  return canvas;
}
