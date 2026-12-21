import type { SparkleNode, VeilPalette } from "./types";

const SPARKLE_COUNT = 22;

export function createSparkleField(): SparkleNode[] {
  const nodes: SparkleNode[] = [];
  for (let i = 0; i < SPARKLE_COUNT; i++) {
    const seed = (i * 0.61803398875) % 1;
    const seedAlt = ((i + 7) * 0.38196601125) % 1;
    nodes.push({
      x: 0.1 + seed * 0.8,
      y: 0.1 + seedAlt * 0.8,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.008 + seed * 0.012)) / 60,
      vy: -(0.01 + seedAlt * 0.014) / 60,
      radius: 0.9 + (i % 3) * 0.55,
      phase: i * 1.15,
      speed: 1.4 + (i % 4) * 0.45,
    });
  }
  return nodes;
}

export function drawCanvas2DFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  palette: VeilPalette,
  sparkles: readonly SparkleNode[],
  revealAmount: number,
  advanceMotion: boolean,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.baseHex;
  ctx.fillRect(0, 0, width, height);

  const prevComposite = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = palette.isDark ? "screen" : "source-over";

  const minSide = Math.min(width, height);
  const orbits = [
    {
      cx: width * (0.34 + 0.19 * Math.sin(timeSec * 0.55)),
      cy: height * (0.36 + 0.17 * Math.cos(timeSec * 0.43)),
      radius: minSide * 0.68,
      color: palette.cloudsRgba[0],
    },
    {
      cx: width * (0.66 + 0.18 * Math.cos(timeSec * 0.48 + 1.1)),
      cy: height * (0.42 + 0.2 * Math.sin(timeSec * 0.38 + 2.2)),
      radius: minSide * 0.64,
      color: palette.cloudsRgba[1],
    },
    {
      cx: width * (0.45 + 0.22 * Math.sin(timeSec * 0.36 + 2.8)),
      cy: height * (0.68 + 0.16 * Math.cos(timeSec * 0.52 + 0.7)),
      radius: minSide * 0.62,
      color: palette.cloudsRgba[2],
    },
    {
      cx: width * (0.6 + 0.17 * Math.cos(timeSec * 0.61 + 4.1)),
      cy: height * (0.62 + 0.18 * Math.sin(timeSec * 0.46 + 1.5)),
      radius: minSide * 0.54,
      color: palette.cloudsRgba[3],
    },
  ] as const;

  for (let i = 0; i < orbits.length; i += 1) {
    const orb = orbits[i]!;
    const grad = ctx.createRadialGradient(
      orb.cx,
      orb.cy,
      0,
      orb.cx,
      orb.cy,
      orb.radius,
    );
    grad.addColorStop(0, orb.color);
    grad.addColorStop(0.55, palette.cloudsMidRgba[i]!);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const sweepPhase = (Math.sin(timeSec * 0.75) + 1) * 0.5;
  const sweepCenter = -0.25 + sweepPhase * 1.5;
  const sweepGrad = ctx.createLinearGradient(0, 0, width, height);
  const start = Math.max(0, Math.min(1, sweepCenter - 0.22));
  const mid = Math.max(0, Math.min(1, sweepCenter));
  const end = Math.max(0, Math.min(1, sweepCenter + 0.22));
  sweepGrad.addColorStop(start, "rgba(255, 255, 255, 0)");
  sweepGrad.addColorStop(mid, palette.sheenRgba);
  sweepGrad.addColorStop(end, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(0, 0, width, height);

  if (revealAmount > 0.01) {
    ctx.fillStyle = `rgba(255, 255, 255, ${(revealAmount * (palette.isDark ? 0.22 : 0.38)).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.globalCompositeOperation = prevComposite;

  for (const node of sparkles) {
    if (advanceMotion) {
      node.x = (node.x + node.vx + 1) % 1;
      node.y = (node.y + node.vy + 1) % 1;
    }
    const pulse =
      0.25 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * node.speed + node.phase));
    const px = node.x * width;
    const py = node.y * height;

    ctx.save();
    ctx.globalAlpha = pulse * (palette.isDark ? 0.8 : 0.68);
    ctx.fillStyle = palette.sparkleRgba;
    ctx.beginPath();
    ctx.arc(px, py, node.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
