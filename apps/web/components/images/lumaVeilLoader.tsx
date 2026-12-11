"use client";

import { memo, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { cn } from "@repo/ui/utils";

export type LumaVeilPhase = "loading" | "revealing" | "idle";

export interface LumaVeilLoaderProps {
  phase?: LumaVeilPhase;
  feathered?: boolean;
  className?: string;
}

type RgbTuple = readonly [number, number, number];

interface VeilPalette {
  isDark: boolean;
  baseHex: string;
  baseRgb: RgbTuple;
  cloudsRgb: readonly [RgbTuple, RgbTuple, RgbTuple, RgbTuple];
  cloudsRgba: readonly [string, string, string, string];
  sheenRgba: string;
  sparkleRgba: string;
}

interface SparkleNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  speed: number;
}

const DEFAULT_CORNER_PX = 99;
const FEATHER_PX = 24;
const FEATHER_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0.16, 0.92],
  [0.33, 0.74],
  [0.5, 0.5],
  [0.67, 0.26],
  [0.84, 0.08],
  [1, 0],
];

const SPARKLE_COUNT = 22;

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision highp float;

  varying vec2 v_uv;

  uniform vec2 u_res;
  uniform float u_time;
  uniform float u_isDark;
  uniform float u_reveal;
  uniform vec3 u_base;
  uniform vec3 u_c0;
  uniform vec3 u_c1;
  uniform vec3 u_c2;
  uniform vec3 u_c3;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      val += amp * noise(p);
      p = rot * p * 2.02 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  float starGlint(vec2 uv, vec2 center, float size) {
    vec2 d = (uv - center) / max(size, 0.0001);
    float core = exp(-dot(d, d) * 10.0);
    float crossX = exp(-abs(d.x) * 2.4) * exp(-abs(d.y) * 14.0);
    float crossY = exp(-abs(d.y) * 2.4) * exp(-abs(d.x) * 14.0);
    return clamp(core + (crossX + crossY) * 0.72, 0.0, 1.0);
  }

  void main() {
    float aspect = u_res.x / max(u_res.y, 1.0);
    vec2 uv = v_uv;
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    float t = u_time;

    // Two-stage domain-warped FBM for silky fluid nebula motion
    vec2 q = vec2(
      fbm(p * 1.45 + vec2(t * 0.14, -t * 0.10)),
      fbm(p * 1.45 + vec2(-t * 0.11 + 5.2, t * 0.13 + 1.3))
    );
    vec2 r = vec2(
      fbm(p * 1.85 + 2.1 * q + vec2(t * 0.18 + 1.7, 9.2)),
      fbm(p * 1.85 + 2.1 * q + vec2(8.3, -t * 0.16 + 2.8))
    );
    float flow = fbm(p * 1.55 + 1.85 * r);

    // Orbiting Gemini-style color clouds
    vec2 o0 = vec2(0.32 + 0.22 * sin(t * 0.52), 0.35 + 0.19 * cos(t * 0.41));
    vec2 o1 = vec2(0.68 + 0.20 * cos(t * 0.45 + 1.1), 0.42 + 0.21 * sin(t * 0.37 + 2.2));
    vec2 o2 = vec2(0.45 + 0.23 * sin(t * 0.35 + 2.8), 0.70 + 0.18 * cos(t * 0.49 + 0.7));
    vec2 o3 = vec2(0.62 + 0.18 * cos(t * 0.57 + 4.1), 0.62 + 0.19 * sin(t * 0.43 + 1.5));

    vec2 warpedUv = uv + (r - 0.5) * 0.18;
    float w0 = exp(-pow(length((warpedUv - o0) * vec2(aspect, 1.0)), 2.0) * 2.4);
    float w1 = exp(-pow(length((warpedUv - o1) * vec2(aspect, 1.0)), 2.0) * 2.6);
    float w2 = exp(-pow(length((warpedUv - o2) * vec2(aspect, 1.0)), 2.0) * 2.5);
    float w3 = exp(-pow(length((warpedUv - o3) * vec2(aspect, 1.0)), 2.0) * 3.1);

    vec3 col = u_base;
    float darkGain = mix(0.62, 1.0, u_isDark);

    if (u_isDark > 0.5) {
      // Screen-like additive luminescence on dark surfaces
      vec3 glow =
        u_c0 * w0 * (0.62 + 0.35 * flow) +
        u_c1 * w1 * (0.56 + 0.35 * q.x) +
        u_c2 * w2 * (0.52 + 0.35 * q.y) +
        u_c3 * w3 * (0.44 + 0.30 * r.x);
      col = 1.0 - (1.0 - col) * (1.0 - clamp(glow * 0.92, 0.0, 0.96));
    } else {
      // Soft pastel translucent blend on light surfaces
      col = mix(col, u_c0, clamp(w0 * (0.42 + 0.22 * flow), 0.0, 0.62));
      col = mix(col, u_c1, clamp(w1 * (0.38 + 0.20 * q.x), 0.0, 0.56));
      col = mix(col, u_c2, clamp(w2 * (0.36 + 0.20 * q.y), 0.0, 0.52));
      col = mix(col, u_c3, clamp(w3 * (0.28 + 0.18 * r.x), 0.0, 0.44));
    }

    // Subtle iridescent internal veil folds
    float fold = smoothstep(0.32, 0.78, flow);
    vec3 foldTint = mix(u_c0, u_c1, r.x);
    col += foldTint * fold * (u_isDark > 0.5 ? 0.12 : 0.08);

    // Diagonal luminous shimmer sweep
    float sweepPhase = fract(t * 0.22);
    float diag = (uv.x * 0.72 + (1.0 - uv.y) * 0.52);
    float sweepPos = mix(-0.35, 1.55, sweepPhase);
    float sweep = exp(-pow((diag - sweepPos) * 5.2, 2.0));
    col += vec3(1.0) * sweep * (u_isDark > 0.5 ? 0.13 : 0.34);

    // Twinkling 4-point starlight glints
    float stars = 0.0;
    for (int i = 0; i < 14; i++) {
      float fi = float(i);
      float sx = fract(fi * 0.6180339 + t * (0.008 + mod(fi, 3.0) * 0.003) * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0));
      float sy = fract((fi + 7.0) * 0.3819660 + t * (0.011 + mod(fi, 4.0) * 0.0025));
      float pulse = 0.2 + 0.8 * pow(0.5 + 0.5 * sin(t * (1.5 + mod(fi, 4.0) * 0.55) + fi * 1.9), 2.2);
      float sz = (0.012 + mod(fi, 3.0) * 0.006);
      vec2 sc = vec2(0.08 + sx * 0.84, 0.08 + sy * 0.84);
      stars += starGlint(uv * vec2(aspect, 1.0), sc * vec2(aspect, 1.0), sz) * pulse;
    }
    col += vec3(0.95, 0.98, 1.0) * stars * (u_isDark > 0.5 ? 0.55 : 0.45) * darkGain;

    // Soft bloom when transitioning into "revealing"
    vec3 bloomTarget = u_isDark > 0.5 ? mix(col, vec3(0.92, 0.95, 1.0), 0.28) : mix(col, vec3(1.0), 0.42);
    col = mix(col, bloomTarget, u_reveal);

    // Micro-dither to prevent 8-bit banding
    float dither = (hash21(gl_FragCoord.xy + fract(t) * 100.0) - 0.5) / 180.0;
    col = clamp(col + dither, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createSparkleField(): SparkleNode[] {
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

function formatRadialCornerMask(
  cx: string,
  cy: string,
  cornerPx: number,
  featherPx: number,
): string {
  const solidPx = Math.max(0, cornerPx - featherPx);
  const stops = FEATHER_STOPS.map(([ratio, alpha]) => {
    const dist = (solidPx + ratio * featherPx).toFixed(2);
    if (alpha === 1) return `rgb(0, 0, 0) ${dist}px`;
    if (alpha === 0) return `transparent ${dist}px`;
    return `rgba(0, 0, 0, ${alpha}) ${dist}px`;
  }).join(", ");
  return `radial-gradient(${cornerPx}px at ${cx} ${cy}, ${stops})`;
}

function formatEdgeFadeStops(featherPx: number): string {
  return [...FEATHER_STOPS]
    .reverse()
    .map(([ratio, alpha]) => {
      const dist = ((1 - ratio) * featherPx).toFixed(2);
      if (alpha === 0) return "transparent";
      if (alpha === 1) return `rgb(0, 0, 0) ${dist}px`;
      return `rgba(0, 0, 0, ${alpha}) ${dist}px`;
    })
    .join(", ");
}

function buildFeatheredMaskStyle(cornerPx: number): CSSProperties {
  const c = Math.max(24, Math.min(DEFAULT_CORNER_PX, Math.round(cornerPx)));
  const doubleCorner = c * 2;
  const edgeFade = formatEdgeFadeStops(FEATHER_PX);
  const tailFade = [...FEATHER_STOPS]
    .slice(1)
    .map(([ratio, alpha]) => {
      const offset = (FEATHER_PX - ratio * FEATHER_PX).toFixed(2);
      if (alpha === 0) return "transparent";
      return `rgba(0, 0, 0, ${alpha}) calc(100% - ${offset}px)`;
    })
    .join(", ");

  const maskImage = [
    formatRadialCornerMask(`${c}px`, `${c}px`, c, FEATHER_PX),
    formatRadialCornerMask("0px", `${c}px`, c, FEATHER_PX),
    formatRadialCornerMask(`${c}px`, "0px", c, FEATHER_PX),
    formatRadialCornerMask("0px", "0px", c, FEATHER_PX),
    `linear-gradient(${edgeFade}, rgb(0, 0, 0) calc(100% - ${FEATHER_PX}px), ${tailFade})`,
    `linear-gradient(to right, ${edgeFade}, rgb(0, 0, 0) 100%)`,
    `linear-gradient(to left, ${edgeFade}, rgb(0, 0, 0) 100%)`,
  ].join(", ");

  const maskPosition = [
    "0px 0px",
    "100% 0px",
    "0px 100%",
    "100% 100%",
    `${c}px 0px`,
    `0px ${c}px`,
    `100% ${c}px`,
  ].join(", ");

  const maskSize = [
    `${c}px ${c}px`,
    `${c}px ${c}px`,
    `${c}px ${c}px`,
    `${c}px ${c}px`,
    `calc(100% - ${doubleCorner}px) 100%`,
    `${c}px calc(100% - ${doubleCorner}px)`,
    `${c}px calc(100% - ${doubleCorner}px)`,
  ].join(", ");

  return {
    borderRadius: `${c}px`,
    maskImage,
    WebkitMaskImage: maskImage,
    maskPosition,
    WebkitMaskPosition: maskPosition,
    maskSize,
    WebkitMaskSize: maskSize,
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskComposite: "add",
    WebkitMaskComposite: "source-over",
  };
}

function parseColorToNormalizedRgb(input: string, fallback: RgbTuple): RgbTuple {
  const trimmed = input.trim();

  const hex6 = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (hex6?.[1]) {
    const n = Number.parseInt(hex6[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  const hex3 = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (hex3?.[1]) {
    const [r, g, b] = hex3[1].split("").map((ch) => Number.parseInt(ch + ch, 16) / 255);
    if (r !== undefined && g !== undefined && b !== undefined) return [r, g, b];
  }

  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(trimmed);
  if (rgb?.[1] && rgb[2] && rgb[3]) {
    return [
      Math.min(1, Number(rgb[1]) / 255),
      Math.min(1, Number(rgb[2]) / 255),
      Math.min(1, Number(rgb[3]) / 255),
    ];
  }

  return fallback;
}

function rgbToCssRgba(rgb: RgbTuple, alpha: number): string {
  return `rgba(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)}, ${alpha})`;
}

function readThemePalette(): VeilPalette {
  const root = document.documentElement;
  const isDark = root.classList.contains("dark");
  const styles = getComputedStyle(root);

  const blueVar = styles.getPropertyValue("--gemini-brand-blue");
  const purpleVar = styles.getPropertyValue("--gemini-brand-purple");
  const cyanVar = styles.getPropertyValue("--gemini-brand-cyan");
  const roseVar = styles.getPropertyValue("--gemini-brand-rose");
  const surfaceVar = styles.getPropertyValue("--gemini-surface").trim();

  if (isDark) {
    const baseRgb = parseColorToNormalizedRgb(surfaceVar, [0.086, 0.098, 0.133]);
    const c0 = parseColorToNormalizedRgb(blueVar, [0.259, 0.522, 0.957]);
    const c1 = parseColorToNormalizedRgb(purpleVar, [0.608, 0.447, 0.796]);
    const c2 = parseColorToNormalizedRgb(cyanVar, [0.106, 0.631, 0.89]);
    const c3 = parseColorToNormalizedRgb(roseVar, [0.851, 0.396, 0.439]);

    return {
      isDark: true,
      baseHex: surfaceVar || "#161922",
      baseRgb,
      cloudsRgb: [c0, c1, c2, c3],
      cloudsRgba: [
        rgbToCssRgba(c0, 0.56),
        rgbToCssRgba(c1, 0.48),
        rgbToCssRgba(c2, 0.44),
        rgbToCssRgba(c3, 0.36),
      ],
      sheenRgba: "rgba(255, 255, 255, 0.11)",
      sparkleRgba: "rgba(255, 255, 255, 0.86)",
    };
  }

  const baseRgb = parseColorToNormalizedRgb(surfaceVar, [0.933, 0.949, 0.984]);
  const c0 = parseColorToNormalizedRgb(blueVar, [0.259, 0.522, 0.957]);
  const c1 = parseColorToNormalizedRgb(purpleVar, [0.608, 0.447, 0.796]);
  const c2 = parseColorToNormalizedRgb(cyanVar, [0.106, 0.631, 0.89]);
  const c3 = parseColorToNormalizedRgb(roseVar, [0.851, 0.396, 0.439]);

  return {
    isDark: false,
    baseHex: surfaceVar || "#eef2fb",
    baseRgb,
    cloudsRgb: [c0, c1, c2, c3],
    cloudsRgba: [
      rgbToCssRgba(c0, 0.38),
      rgbToCssRgba(c1, 0.34),
      rgbToCssRgba(c2, 0.32),
      rgbToCssRgba(c3, 0.25),
    ],
    sheenRgba: "rgba(255, 255, 255, 0.46)",
    sparkleRgba: "rgba(255, 255, 255, 0.94)",
  };
}

interface WebGLRendererHandle {
  render: (
    pixelWidth: number,
    pixelHeight: number,
    timeSec: number,
    palette: VeilPalette,
    revealAmount: number,
  ) => void;
  dispose: () => void;
}

function createWebGLRenderer(
  canvas: HTMLCanvasElement,
): WebGLRendererHandle | null {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const compile = (type: number, source: string): WebGLShader | null => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    return null;
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const posLoc = gl.getAttribLocation(program, "a_pos");
  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uIsDark = gl.getUniformLocation(program, "u_isDark");
  const uReveal = gl.getUniformLocation(program, "u_reveal");
  const uBase = gl.getUniformLocation(program, "u_base");
  const uC0 = gl.getUniformLocation(program, "u_c0");
  const uC1 = gl.getUniformLocation(program, "u_c1");
  const uC2 = gl.getUniformLocation(program, "u_c2");
  const uC3 = gl.getUniformLocation(program, "u_c3");

  return {
    render(pixelWidth, pixelHeight, timeSec, palette, revealAmount) {
      if (gl.isContextLost()) return;
      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(uRes, pixelWidth, pixelHeight);
      gl.uniform1f(uTime, timeSec);
      gl.uniform1f(uIsDark, palette.isDark ? 1 : 0);
      gl.uniform1f(uReveal, revealAmount);
      gl.uniform3fv(uBase, palette.baseRgb);
      gl.uniform3fv(uC0, palette.cloudsRgb[0]);
      gl.uniform3fv(uC1, palette.cloudsRgb[1]);
      gl.uniform3fv(uC2, palette.cloudsRgb[2]);
      gl.uniform3fv(uC3, palette.cloudsRgb[3]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

function drawCanvas2DFrame(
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

  for (const orb of orbits) {
    const grad = ctx.createRadialGradient(
      orb.cx,
      orb.cy,
      0,
      orb.cx,
      orb.cy,
      orb.radius,
    );
    grad.addColorStop(0, orb.color);
    grad.addColorStop(0.55, orb.color.replace(/[\d.]+\)$/, "0.14)"));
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

function applyFeatheredMask(
  canvas: HTMLCanvasElement,
  cornerPx: number,
  enabled: boolean,
): void {
  if (!enabled) {
    canvas.style.borderRadius = "";
    canvas.style.maskImage = "";
    canvas.style.removeProperty("-webkit-mask-image");
    canvas.style.maskPosition = "";
    canvas.style.removeProperty("-webkit-mask-position");
    canvas.style.maskSize = "";
    canvas.style.removeProperty("-webkit-mask-size");
    return;
  }

  const mask = buildFeatheredMaskStyle(cornerPx);
  canvas.style.borderRadius = String(mask.borderRadius ?? "");
  canvas.style.maskImage = String(mask.maskImage ?? "");
  canvas.style.setProperty("-webkit-mask-image", String(mask.WebkitMaskImage ?? ""));
  canvas.style.maskPosition = String(mask.maskPosition ?? "");
  canvas.style.setProperty("-webkit-mask-position", String(mask.WebkitMaskPosition ?? ""));
  canvas.style.maskSize = String(mask.maskSize ?? "");
  canvas.style.setProperty("-webkit-mask-size", String(mask.WebkitMaskSize ?? ""));
}

export const LumaVeilLoader = memo(function LumaVeilLoader({
  phase = "loading",
  feathered = true,
  className,
}: LumaVeilLoaderProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<LumaVeilPhase>(phase);
  const featheredRef = useRef<boolean>(feathered);
  const syncPlaybackRef = useRef<(() => void) | null>(null);
  const syncMaskRef = useRef<(() => void) | null>(null);

  const baseMaskStyle = useMemo(
    () => (feathered ? buildFeatheredMaskStyle(DEFAULT_CORNER_PX) : undefined),
    [feathered],
  );

  useEffect(() => {
    phaseRef.current = phase;
    syncPlaybackRef.current?.();
  }, [phase]);

  useEffect(() => {
    featheredRef.current = feathered;
    syncMaskRef.current?.();
  }, [feathered]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const webgl = createWebGLRenderer(canvas);
    const ctx2d = webgl ? null : canvas.getContext("2d");
    if (!webgl && !ctx2d) return;

    const sparkles = createSparkleField();
    let palette = readThemePalette();
    let cssWidth = host.clientWidth;
    let cssHeight = host.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId: number | null = null;
    let isVisible = true;
    let isDocumentHidden = document.hidden;
    let revealAmount = phaseRef.current === "revealing" ? 1 : 0;

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let prefersReducedMotion = reducedMotionQuery.matches;

    const syncMask = () => {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      const cornerPx = Math.min(
        DEFAULT_CORNER_PX,
        Math.max(28, Math.round(Math.min(cssWidth, cssHeight) * 0.22)),
      );
      applyFeatheredMask(canvas, cornerPx, featheredRef.current);
    };
    syncMaskRef.current = syncMask;

    const syncCanvasDimensions = () => {
      cssWidth = host.clientWidth;
      cssHeight = host.clientHeight;
      if (cssWidth <= 0 || cssHeight <= 0) return;

      // Cap WebGL backing store DPR to keep GPU fill-rate lightweight
      dpr = Math.min(window.devicePixelRatio || 1, webgl ? 1.5 : 2);
      const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
      const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      syncMask();
    };

    const drawFrame = (timeSec: number, advanceMotion: boolean) => {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      if (webgl) {
        webgl.render(
          canvas.width,
          canvas.height,
          timeSec,
          palette,
          revealAmount,
        );
      } else if (ctx2d) {
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawCanvas2DFrame(
          ctx2d,
          cssWidth,
          cssHeight,
          timeSec,
          palette,
          sparkles,
          revealAmount,
          advanceMotion,
        );
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const startTime = performance.now();
    let lastFrameTime = startTime;

    const tick = (now: number) => {
      rafId = null;
      if (
        !isVisible ||
        isDocumentHidden ||
        prefersReducedMotion ||
        phaseRef.current === "idle"
      ) {
        return;
      }

      const dt = Math.min(0.1, (now - lastFrameTime) / 1000);
      lastFrameTime = now;

      const targetReveal = phaseRef.current === "revealing" ? 1 : 0;
      revealAmount += (targetReveal - revealAmount) * Math.min(1, dt * 6);

      const elapsedSec = (now - startTime) / 1000;
      drawFrame(elapsedSec, true);

      rafId = window.requestAnimationFrame(tick);
    };

    const updatePlayback = () => {
      if (!isVisible || isDocumentHidden || phaseRef.current === "idle") {
        stopLoop();
        return;
      }
      if (prefersReducedMotion) {
        stopLoop();
        revealAmount = phaseRef.current === "revealing" ? 1 : 0;
        drawFrame(1.4, false);
        return;
      }
      if (rafId === null) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    syncPlaybackRef.current = updatePlayback;

    syncCanvasDimensions();
    updatePlayback();

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasDimensions();
      if (prefersReducedMotion && phaseRef.current !== "idle") {
        drawFrame(1.4, false);
      }
    });
    resizeObserver.observe(host);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        updatePlayback();
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(host);

    const themeObserver = new MutationObserver(() => {
      palette = readThemePalette();
      if (prefersReducedMotion && phaseRef.current !== "idle") {
        drawFrame(1.4, false);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const handleVisibilityChange = () => {
      isDocumentHidden = document.hidden;
      updatePlayback();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const handleMotionChange = (event: MediaQueryListEvent) => {
      prefersReducedMotion = event.matches;
      updatePlayback();
    };
    reducedMotionQuery.addEventListener("change", handleMotionChange);

    return () => {
      stopLoop();
      syncPlaybackRef.current = null;
      syncMaskRef.current = null;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      reducedMotionQuery.removeEventListener("change", handleMotionChange);
      webgl?.dispose();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-phase={phase}
      className={cn(
        "pointer-events-none relative h-full w-full select-none overflow-hidden transition-opacity duration-700 ease-out",
        phase === "loading" && "opacity-100",
        phase === "revealing" && "opacity-0",
        phase === "idle" && "opacity-0",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        style={baseMaskStyle}
        className="block h-full w-full"
      />
    </div>
  );
});