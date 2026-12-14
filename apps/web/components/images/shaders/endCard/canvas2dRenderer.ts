import type { CursorUniformState, EndCardRenderer } from "./types";

/**
 * Software/low-end 2D fallback renderer used when hardware WebGL2 is unavailable
 * (e.g., headless software Chromium or GPU-disabled sessions) so the atmospheric
 * glow + rotating 45deg stippled honeycomb dot matrix still renders without stalls.
 */
export class EndCardCanvas2DRenderer implements EndCardRenderer {
  private logicalWidth = 1;
  private logicalHeight = 1;
  private time = 2.5;
  private envelope = 1;
  private cursor: CursorUniformState = {
    uvX: 0.5,
    uvY: 0.4,
    velX: 0,
    velY: 0,
    presence: 0,
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
    private readonly sourceCanvas: HTMLCanvasElement,
  ) {}

  resize(width: number, height: number, dpr: number) {
    if (width <= 0 || height <= 0) return;
    this.logicalWidth = width;
    this.logicalHeight = height;
    const pxW = Math.max(1, Math.round(width * dpr));
    const pxH = Math.max(1, Math.round(height * dpr));
    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  update(
    _dtSeconds: number,
    sweepTimeSeconds: number,
    envelope: number,
    reducedMotion: boolean,
    cursor: CursorUniformState,
  ) {
    this.envelope = envelope;
    this.time = reducedMotion ? 2.5 : sweepTimeSeconds;
    this.cursor = cursor;
  }

  render() {
    const { ctx, logicalWidth: w, logicalHeight: h, envelope, time } = this;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, w, h);

    // 1. Background cover-fitted gradient field + soft dodge bloom
    ctx.save();
    ctx.globalAlpha = 0.52 + 0.44 * envelope;
    const srcAspect = this.sourceCanvas.width / this.sourceCanvas.height;
    const viewAspect = w / h;
    let drawW = w;
    let drawH = h;
    let drawX = 0;
    let drawY = 0;
    if (viewAspect > srcAspect) {
      drawH = w / srcAspect;
      drawY = (h - drawH) * 0.5;
    } else {
      drawW = h * srcAspect;
      drawX = (w - drawW) * 0.5;
    }
    ctx.drawImage(this.sourceCanvas, drawX, drawY, drawW, drawH);

    // Cursor luminous highlight when hovering
    if (this.cursor.presence > 0.01) {
      const cx = this.cursor.uvX * w;
      const cy = this.cursor.uvY * h;
      const hoverGrad = ctx.createRadialGradient(
        cx,
        cy,
        0,
        cx,
        cy,
        Math.max(w, h) * 0.55,
      );
      hoverGrad.addColorStop(
        0,
        `rgba(226, 238, 255, ${(0.24 * this.cursor.presence).toFixed(3)})`,
      );
      hoverGrad.addColorStop(1, "rgba(226, 238, 255, 0)");
      ctx.fillStyle = hoverGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. 45-deg rotated honeycomb stippled halftone dots (matched to vkvxof lattice)
    // Quantize dots into 8 opacity buckets to render in ~8 draw calls instead of 5,000+ calls/frame.
    if (envelope > 0.02) {
      const ALPHA_BUCKETS = 8;
      const TWO_PI = Math.PI * 2;
      const INV_SQRT2 = 0.70710678;
      const spacing = 7.4;
      const rowHeight = spacing;
      const diag = Math.hypot(w, h);
      const sweepPhase = 0.5 - 0.5 * Math.cos((Math.PI * time) / 8);
      const invW = 1 / Math.max(1, w);
      const invH = 1 / Math.max(1, h);

      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate(-Math.PI / 4);

      const cols = Math.ceil(diag / spacing) + 2;
      const rows = Math.ceil(diag / rowHeight) + 2;
      const halfCols = cols >> 1;
      const halfRows = rows >> 1;

      const bucketPaths: Path2D[] = [];
      for (let b = 0; b < ALPHA_BUCKETS; b++) {
        bucketPaths.push(new Path2D());
      }
      const bucketHasDots = new Uint8Array(ALPHA_BUCKETS);

      for (let r = -halfRows; r <= halfRows; r++) {
        const offsetX = (r & 1) === 0 ? 0 : spacing * 0.5;
        const y = r * rowHeight;

        for (let c = -halfCols; c <= halfCols; c++) {
          const x = c * spacing + offsetX;
          const normX = 0.5 + (x + y) * INV_SQRT2 * invW;
          const normY = 0.5 + (-x + y) * INV_SQRT2 * invH;

          if (normX < -0.04 || normX > 1.04 || normY < -0.04 || normY > 1.04) {
            continue;
          }

          const edgeX = Math.abs(normX - 0.5) * 2;
          const edgeY = Math.abs(normY - 0.42) * 1.75;
          const perimeter = Math.min(1, Math.hypot(edgeX * 0.75, edgeY * 0.95));
          const wave =
            0.5 +
            0.5 *
              Math.sin(
                normX * 4.2 + normY * 3.1 + time * 0.75 + sweepPhase * 1.8,
              );
          const dotAlpha =
            envelope *
            Math.max(
              0.08,
              Math.min(0.82, perimeter * 0.72 + wave * 0.28 - 0.14),
            );

          if (dotAlpha <= 0.04) continue;
          const dotRadius = 0.75 + dotAlpha * 0.7;
          const bucketIndex = Math.min(
            ALPHA_BUCKETS - 1,
            Math.max(0, Math.floor((dotAlpha / 0.85) * ALPHA_BUCKETS)),
          );
          const path = bucketPaths[bucketIndex]!;
          path.moveTo(x + dotRadius, y);
          path.arc(x, y, dotRadius, 0, TWO_PI);
          bucketHasDots[bucketIndex] = 1;
        }
      }

      for (let b = 0; b < ALPHA_BUCKETS; b++) {
        if (!bucketHasDots[b]) continue;
        const bucketAlpha = (((b + 0.5) / ALPHA_BUCKETS) * 0.82).toFixed(3);
        ctx.fillStyle = `rgba(244, 248, 255, ${bucketAlpha})`;
        ctx.fill(bucketPaths[b]!);
      }
    }

    ctx.restore();
  }

  isLost() {
    return false;
  }

  dispose() {
    this.ctx.clearRect(0, 0, this.logicalWidth, this.logicalHeight);
  }
}
