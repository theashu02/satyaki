"use client";

import { useEffect, useId, useRef } from "react";
import { NOT_FOUND_STYLES as s } from "@/css/notFound.styles";

type Point = readonly [number, number];

const BASE_W = 1440;
const BASE_H = 900;
const GLYPH_W = 1466.4;
const GLYPH_H = 868.8;
const INV_GLYPH_W = 1 / GLYPH_W;
const INV_GLYPH_H = 1 / GLYPH_H;
const MAX_EYE_OFFSET_PX = 50;
const EYE_REPEL_RADIUS_PX = 300;
const SETTLE_EPSILON = 0.001;
const EYE_SETTLE_EPSILON = 0.05;

const KEYFRAMES: ReadonlyArray<{ q: readonly [Point, Point, Point, Point]; skew: number }> = [
  { q: [[534.1, 127.7], [1378.1, 25], [1198.5, 484.9], [-150.7, 985.6]], skew: 25 },
  { q: [[237.9, 173.9], [1512.4, 4.6], [1073.8, 591.5], [-256.8, 1116]], skew: -10 },
  { q: [[273.4, 197.5], [1157.9, 80.1], [1449.1, 897.1], [-68.2, 850.9]], skew: -8 },
  { q: [[428.8, 374.1], [1227, 13.6], [1559.9, 986], [-169.6, 890.4]], skew: -6 },
];

const LAST_KEYFRAME_INDEX = KEYFRAMES.length - 1;

const GLYPHS_PATH =
  "M76.4 284.8h52.8v-68h20v-48h-20.4V4.8H66l-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8L57 28l-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8L24 113l-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9v42h76.4v64zm-34-116 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9h2v85.2H46.2zm202.8 120.8 4.4-.1 4.3-.3 4.2-.5 4.1-.6 3.9-.8 3.8-1 3.7-1.2 3.6-1.4 3.4-1.5 3.3-1.6 3.2-1.8 3-2 2.9-2.1 2.7-2.3 2.6-2.4 2.4-2.5 2.2-2.6 2.1-2.8 1.9-2.9 1.8-3 1.6-3.2 1.4-3.2 1.2-3.3 1.1-3.5.8-3.5.7-3.7.5-3.7.3-3.8.1-3.9v-160l-.1-4.1-.3-4-.5-3.9-.7-3.7-.9-3.7-1.1-3.4-1.2-3.4-1.5-3.2-1.6-3-1.7-3-2-2.8-2-2.6-2.3-2.5-2.4-2.4-2.5-2.3-2.7-2-2.8-2-2.9-1.8-3.1-1.7-3.1-1.5-3.3-1.4-3.4-1.3-3.5-1.1-3.7-.9-3.7-.8-3.8-.7-3.9-.5-3.9-.4-4.1-.2-4.1-.1-3.9.1-3.8.2-3.7.4-3.7.6-3.6.7-3.6.9-3.4 1-3.4 1.2-3.3 1.3-3.2 1.5-3.1 1.6-3 1.8-2.9 1.9-2.7 2.1-2.6 2.2-2.6 2.4-2.3 2.4-2.3 2.7-2 2.7-2 2.9-1.7 3.1-1.7 3.1-1.4 3.3-1.3 3.5-1 3.5-1 3.7-.7 3.8-.5 4-.3 4-.1 4.2v158l.1 4 .2 3.9.5 3.7.6 3.7.7 3.5 1 3.5 1.1 3.3 1.2 3.1 1.5 3.1 1.6 3 1.7 2.8 1.9 2.7 2.1 2.5 2.2 2.5 2.4 2.3 2.5 2.1 2.7 2 2.9 1.9 3 1.8 3.1 1.6 3.3 1.4 3.4 1.4 3.6 1.1 3.8 1 3.8.9 4 .7 4.2.6 4.3.4 4.4.2zm-.4-45.2-3.6-.4-3.2-1-2.9-1.7-2.4-2.1-2-2.7-1.5-3.1-.9-3.4-.3-3.6V62.8l.3-3.7.8-3.4 1.3-3 1.9-2.6 2.2-2.1 2.8-1.5 3.1-1 3.6-.3 3.6.3 3.3.9 2.9 1.5 2.6 2 2 2.5 1.5 2.9 1 3.4.3 3.7v164l-.3 3.8-.9 3.4-1.4 3.1-1.8 2.6-2.4 2.1-2.8 1.7-3.2 1zM416 284.8h52.8v-68h20v-48h-20.4V4.8h-62.8l-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.8-1.5 3.9-1.5 3.9-1.5 3.8-1.5 3.9v42H416v64zm-34-116 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9 1.4-3.9 1.5-3.9 1.4-3.8 1.5-3.9h2v85.2h-30.2z";

const RIGHT_EYE_OUTLINE =
  "m86.255 0 8.488 3.625.061 2.545 5.087 2.161.059 2.54 5.081 2.156.183 8.188 5.075 2.166.612 27.461.035.744a.26.26 0 0 1-.159.096l-4.855.967.255 11.29-4.996.997.125 5.643-5 1.002.13 5.64-14.856 2.982-8.496-3.775-.06-2.38-5.089-2.26-.059-2.385-5.1-2.26-.196-8.054-5.108-2.252-.641-25.793-.036-1.571a5.5 5.5 0 0 1-.018-.965l5.027-.981-.28-11.344 5.034-.979-.14-5.674 5.03-.972-.137-5.677L86.123.021zm-4.927 70.203.044 1.87.037 1.739.05.756 14.702-2.94c.061-.012.166-.07.162-.113l-.015-.19-.037-1.945-.045-1.898-.014-1.537 4.872-.976c.091-.018.129-.172.124-.245l-.042-.683-.033-1.777-.045-1.981-.045-1.982-.046-1.981-.037-1.827-.033-.782.097-.07 4.812-.96c.078-.015.108-.116.105-.211l-.043-1.49-.037-1.776-.045-1.981-.045-2.026-.045-1.982-.045-2.027-.045-1.98-.045-1.982-.045-2.027-.045-1.982-.045-2.026-.046-1.982-.045-1.981-.042-1.987-.053-.887-4.955.964-.047-.862-.035-1.778-.045-1.98-.046-1.982-.046-1.981-.036-1.784-.047-.959-4.964.964-.06-1.31-.035-1.35-.032-1.685-.052-1.319-14.89 2.89c-.056.453-.002.885.008 1.327l.032 1.598.038 1.693.017 1.07-5.016.98.017.874.037 1.688.043 1.852.042 1.303 9.973-1.944.088.07.03 1.557.043 1.852.023 1.28c.005.304.012.583.066.89l4.965-.967.044.886.036 1.732.046 1.936.045 1.936.045 1.937.045 1.936.045 1.937.045 1.936.045 1.937.045 1.937.045 1.936.045 1.936.045 1.937.046 1.936.036 1.782.002.64-4.772.945a.45.45 0 0 0-.207.098c-.033.04-.005.162-.004.226l.037 1.938.045 1.853.018 1.59-3.46.69-6.366 1.269a.36.36 0 0 0-.176.09c-.02.027-.02.115-.018.163l.028.992.034 1.395.035 1.594.04 1.49 5.012-.99.037 1.28z";

const RIGHT_EYE_FILL =
  "m81.329 70.201-.037-1.28-5.014.992-.039-1.491-.035-1.595-.034-1.394-.028-.993c-.001-.047-.002-.135.019-.163a.36.36 0 0 1 .175-.09l6.366-1.269 3.46-.689-.018-1.59-.045-1.853-.037-1.938c-.001-.064-.029-.186.005-.226a.45.45 0 0 1 .206-.098l4.772-.945-.002-.64-.036-1.782-.046-1.937-.045-1.936-.045-1.936-.045-1.937-.045-1.936-.045-1.937-.045-1.936-.045-1.937-.045-1.936-.045-1.937-.045-1.936-.046-1.936-.035-1.732-.044-.886-4.966.967a5.5 5.5 0 0 1-.066-.89l-.022-1.28-.044-1.852-.03-1.557-.088-.07-9.973 1.944-.042-1.303-.043-1.852-.036-1.688-.017-.874 5.015-.98-.017-1.07-.037-1.694-.033-1.597c-.01-.442-.063-.874-.008-1.327l14.89-2.89.052 1.318.032 1.686.034 1.35.061 1.31 4.965-.964.046.96.036 1.782.046 1.982.046 1.981.045 1.981.035 1.777.047.862 4.956-.963.052.886.042 1.987.045 1.982.046 1.982.045 2.026.045 1.982.045 2.026.045 1.982.045 1.981.045 2.027.045 1.981.045 2.027.045 1.98.037 1.777.043 1.49c.003.095-.027.195-.105.21l-4.812.96-.097.07.033.783.038 1.827.045 1.981.045 1.982.045 1.98.034 1.778.042.682c.004.074-.034.227-.124.245l-4.873.977.014 1.536.045 1.899.037 1.945.016.19c.003.043-.102.1-.163.113l-14.701 2.94-.051-.757-.037-1.738-.044-1.87z";

const LEFT_EYE_OUTLINE =
  "M24.89 88.78h-.128l-8.44-3.778-.064-2.382-5.084-2.256-.065-2.389-5.098-2.26-.196-8.053-5.108-2.253-.593-23.902-.053-1.7-.016-1.694L0 38.025v-.946l5.039-.98-.28-11.345 5.033-.976-.139-5.676 5.03-.972-.136-5.676L29.44 8.578l8.535 3.62.063 2.546 5.086 2.16.06 2.54 5.08 2.156.184 8.188 5.075 2.167.63 28.273-4.996.994.254 11.29-4.996.997.125 5.643-4.998 1.001.126 5.643zm-.367-11.283.04 1.26.044 1.888.037 1.739.05.757 14.666-2.934c.078-.015.202-.068.198-.118l-.016-.192-.036-1.945-.044-1.898-.014-1.536 4.976-1-.016-.818-.038-1.828-.046-2.017-.045-1.982-.045-1.981-.038-1.828-.022-.834 4.993-.998-.026-1.431-.045-2.025-.045-1.982-.045-2.026-.045-1.982-.045-2.026-.045-1.982-.045-1.981-.045-2.027-.045-1.981-.045-2.027-.046-1.981-.045-1.982-.043-1.987-.043-.888-4.964.964-.047-.861-.035-1.777-.046-1.981-.045-1.982-.046-1.981-.036-1.783-.047-.96-4.957.963c-.064-.418-.057-.83-.068-1.264l-.033-1.35-.034-1.73-.051-1.32-14.89 2.89c-.056.453-.002.885.007 1.328l.033 1.597.037 1.693.008 1.073-5.006.977.017.874.036 1.688.043 1.852.042 1.303 10.051-1.958.04 1.64.044 1.853.022 1.28c.005.304.012.583.066.89l4.965-.967.044.886.036 1.732.046 1.936.045 1.936.045 1.937.045 1.936.045 1.937.045 1.936.045 1.937.045 1.937.045 1.936.045 1.937.045 1.936.046 1.936.036 1.782.002.64-4.808.953c-.067.013-.184.067-.182.12l.005.197.04 1.937.043 1.854.019 1.59-3.461.689-6.366 1.27a.36.36 0 0 0-.175.089c-.021.028-.02.116-.019.164l.028.992.035 1.394.035 1.595.034 1.45.282-.01 4.733-.941z";

const LEFT_EYE_FILL =
  "m24.523 77.492-4.733.94-.282.012-.034-1.451-.035-1.595-.035-1.394-.028-.993c-.001-.047-.002-.135.019-.163a.36.36 0 0 1 .175-.09l6.366-1.27 3.46-.688-.018-1.59-.044-1.854-.04-1.937-.005-.198c-.001-.052.116-.106.183-.12l4.808-.952-.002-.64-.037-1.782-.045-1.937-.045-1.936-.045-1.937-.045-1.936-.045-1.936-.045-1.937-.045-1.936-.045-1.937-.046-1.937-.045-1.936-.045-1.936-.045-1.936-.036-1.732-.044-.886-4.965.966a5.5 5.5 0 0 1-.067-.89l-.021-1.28-.044-1.852-.04-1.64-10.051 1.958-.042-1.303-.043-1.852-.036-1.688-.017-.875 5.006-.976-.008-1.073-.037-1.693-.033-1.598c-.009-.442-.063-.874-.008-1.327l14.89-2.89.052 1.319.034 1.73.033 1.35c.01.434.004.846.068 1.265l4.957-.963.047.96.036 1.783.046 1.981.045 1.982.046 1.98.035 1.778.047.86 4.964-.963.043.888.043 1.987.045 1.981.046 1.982.045 2.026.045 1.982.045 2.027.045 1.981.045 1.982.045 2.026.045 1.982.045 2.026.045 1.982.045 2.025.026 1.431-4.993.998.022.834.037 1.827.046 1.982.045 1.981.046 2.018.038 1.827.016.82-4.976.998.014 1.537.044 1.898.036 1.945.015.192c.005.05-.119.103-.197.118l-14.665 2.933-.051-.757-.037-1.738-.044-1.888-.04-1.26z";

// Reusable scratch buffers avoid per-frame array allocations during pointer motion.
const mViewport = new Float64Array(9);
const mHomography = new Float64Array(9);
const mNormSkew = new Float64Array(9);
const mTemp = new Float64Array(9);
const mOut = new Float64Array(9);
const qX = new Float64Array(4);
const qY = new Float64Array(4);

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function mul3x3Into(a: Float64Array, b: Float64Array, out: Float64Array): void {
  for (let row = 0; row < 3; row += 1) {
    const r = row * 3;
    const a0 = a[r]!;
    const a1 = a[r + 1]!;
    const a2 = a[r + 2]!;
    out[r] = a0 * b[0]! + a1 * b[3]! + a2 * b[6]!;
    out[r + 1] = a0 * b[1]! + a1 * b[4]! + a2 * b[7]!;
    out[r + 2] = a0 * b[2]! + a1 * b[5]! + a2 * b[8]!;
  }
}

function computeGlyphTransform(k: number, tilt: number, width: number, height: number): string {
  if (width <= 0 || height <= 0) return "";

  const clampedK = clamp(k, 0, LAST_KEYFRAME_INDEX);
  const index = Math.min(LAST_KEYFRAME_INDEX - 1, Math.floor(clampedK));
  const t = clampedK - index;
  const from = KEYFRAMES[index]!;
  const to = KEYFRAMES[index + 1]!;

  for (let i = 0; i < 4; i += 1) {
    qX[i] = lerp(from.q[i]![0], to.q[i]![0], t);
    qY[i] = lerp(from.q[i]![1], to.q[i]![1], t);
  }

  if (tilt !== 0) {
    const centerX = (qX[0]! + qX[1]! + qX[2]! + qX[3]!) * 0.25;
    const topFactor = 1 - tilt;
    const bottomFactor = 1 + tilt;
    qX[0] = centerX + (qX[0]! - centerX) * topFactor;
    qX[1] = centerX + (qX[1]! - centerX) * topFactor;
    qX[2] = centerX + (qX[2]! - centerX) * bottomFactor;
    qX[3] = centerX + (qX[3]! - centerX) * bottomFactor;
  }

  const p0x = qX[0]!;
  const p0y = qY[0]!;
  const p1x = qX[1]!;
  const p1y = qY[1]!;
  const p2x = qX[2]!;
  const p2y = qY[2]!;
  const p3x = qX[3]!;
  const p3y = qY[3]!;

  const dx1 = p1x - p2x;
  const dx2 = p3x - p2x;
  const dy1 = p1y - p2y;
  const dy2 = p3y - p2y;
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) return "";

  const sumX = p0x - p1x + p2x - p3x;
  const sumY = p0y - p1y + p2y - p3y;
  const g = (sumX * dy2 - dx2 * sumY) / det;
  const h = (dx1 * sumY - sumX * dy1) / det;

  mHomography[0] = p1x - p0x + g * p1x;
  mHomography[1] = p3x - p0x + h * p3x;
  mHomography[2] = p0x;
  mHomography[3] = p1y - p0y + g * p1y;
  mHomography[4] = p3y - p0y + h * p3y;
  mHomography[5] = p0y;
  mHomography[6] = g;
  mHomography[7] = h;
  mHomography[8] = 1;

  const skewTan = Math.tan((lerp(from.skew, to.skew, t) * Math.PI) / 180);
  mNormSkew[0] = INV_GLYPH_W;
  mNormSkew[1] = -skewTan * INV_GLYPH_W;
  mNormSkew[2] = (GLYPH_H * skewTan * 0.5) * INV_GLYPH_W;
  mNormSkew[3] = 0;
  mNormSkew[4] = INV_GLYPH_H;
  mNormSkew[5] = 0;
  mNormSkew[6] = 0;
  mNormSkew[7] = 0;
  mNormSkew[8] = 1;

  if (width < 768) {
    mViewport[0] = width / BASE_W;
    mViewport[1] = 0;
    mViewport[2] = 0;
    mViewport[3] = 0;
    mViewport[4] = (0.6 * height) / BASE_H;
    mViewport[5] = 0.4 * height;
  } else {
    const scale = Math.min(width / BASE_W, height / BASE_H);
    mViewport[0] = scale;
    mViewport[1] = 0;
    mViewport[2] = (width - BASE_W * scale) * 0.5;
    mViewport[3] = 0;
    mViewport[4] = scale;
    mViewport[5] = (height - BASE_H * scale) * 0.5;
  }
  mViewport[6] = 0;
  mViewport[7] = 0;
  mViewport[8] = 1;

  mul3x3Into(mHomography, mNormSkew, mTemp);
  mul3x3Into(mViewport, mTemp, mOut);

  return `matrix3d(${mOut[0]},${mOut[3]},0,${mOut[6]},${mOut[1]},${mOut[4]},0,${mOut[7]},0,0,1,0,${mOut[2]},${mOut[5]},0,1)`;
}

export function NotFoundScene() {
  const gradientId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const glyphsRef = useRef<SVGSVGElement>(null);
  const eyesRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const glyphs = glyphsRef.current;
    const eyes = eyesRef.current;
    if (!stage || !glyphs || !eyes) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    let disposed = false;
    let width = stage.clientWidth || window.innerWidth;
    let height = stage.clientHeight || window.innerHeight;
    let eyeCenterX = 0;
    let eyeCenterY = 0;
    let interacting = false;
    let frameId: number | null = null;
    let lastTime = 0;
    let listenersAttached = false;

    const restK = () => (width < 768 ? 1.7 : 0);
    const state = { k: restK(), tilt: 0, eyeX: 0, eyeY: 0 };
    const target = { k: state.k, tilt: 0, eyeX: 0, eyeY: 0 };

    const measureEyeCenter = () => {
      const rect = eyes.getBoundingClientRect();
      eyeCenterX = rect.left + rect.width * 0.5 - state.eyeX;
      eyeCenterY = rect.top + rect.height * 0.5 - state.eyeY;
    };

    const applyTransforms = () => {
      const transform = computeGlyphTransform(state.k, state.tilt, width, height);
      if (transform) glyphs.style.transform = transform;
      eyes.style.transform = `translate3d(${state.eyeX.toFixed(2)}px, ${state.eyeY.toFixed(2)}px, 0)`;
    };

    const stopFrame = () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
      lastTime = 0;
    };

    const snapToTarget = () => {
      stopFrame();
      state.k = target.k;
      state.tilt = target.tilt;
      state.eyeX = target.eyeX;
      state.eyeY = target.eyeY;
      applyTransforms();
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      const glyphFactor = 1 - Math.exp(-5.5 * dt);
      const eyeFactor = 1 - Math.exp(-7 * dt);

      state.k = lerp(state.k, target.k, glyphFactor);
      state.tilt = lerp(state.tilt, target.tilt, glyphFactor);
      state.eyeX = lerp(state.eyeX, target.eyeX, eyeFactor);
      state.eyeY = lerp(state.eyeY, target.eyeY, eyeFactor);

      const settled =
        Math.abs(target.k - state.k) < SETTLE_EPSILON &&
        Math.abs(target.tilt - state.tilt) < SETTLE_EPSILON &&
        Math.abs(target.eyeX - state.eyeX) < EYE_SETTLE_EPSILON &&
        Math.abs(target.eyeY - state.eyeY) < EYE_SETTLE_EPSILON;

      if (settled) {
        snapToTarget();
      } else {
        applyTransforms();
        frameId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (disposed || reducedMotion || document.hidden || frameId !== null) return;
      frameId = requestAnimationFrame(tick);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" || width <= 0 || height <= 0) return;
      interacting = true;

      const nx = clamp(event.clientX / width, 0, 1);
      const ny = clamp(event.clientY / height, 0, 1);
      target.k = nx * LAST_KEYFRAME_INDEX;
      target.tilt = (0.5 - ny) * 0.2;

      const dx = event.clientX - eyeCenterX;
      const dy = event.clientY - eyeCenterY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        const offset = MAX_EYE_OFFSET_PX * Math.min(1, dist / EYE_REPEL_RADIUS_PX);
        target.eyeX = (-dx / dist) * offset;
        target.eyeY = (-dy / dist) * offset;
      }

      scheduleTick();
    };

    const handleReset = () => {
      interacting = false;
      target.k = restK();
      target.tilt = 0;
      target.eyeX = 0;
      target.eyeY = 0;
      scheduleTick();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) snapToTarget();
    };

    const attachPointerListeners = () => {
      if (listenersAttached) return;
      listenersAttached = true;
      window.addEventListener("pointermove", handlePointerMove, { passive: true });
      document.addEventListener("mouseleave", handleReset);
      window.addEventListener("blur", handleReset);
      document.addEventListener("visibilitychange", handleVisibilityChange);
    };

    const detachPointerListeners = () => {
      if (!listenersAttached) return;
      listenersAttached = false;
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", handleReset);
      window.removeEventListener("blur", handleReset);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        detachPointerListeners();
        interacting = false;
        target.k = restK();
        target.tilt = 0;
        target.eyeX = 0;
        target.eyeY = 0;
        snapToTarget();
      } else {
        measureEyeCenter();
        attachPointerListeners();
      }
    };

    const resizeObserver = new ResizeObserver(([entry]) => {
      if (!entry || disposed) return;
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      measureEyeCenter();
      if (!interacting) {
        target.k = restK();
        if (reducedMotion) {
          snapToTarget();
          return;
        }
      }
      applyTransforms();
      scheduleTick();
    });

    resizeObserver.observe(stage);
    motionQuery.addEventListener("change", handleMotionChange);
    measureEyeCenter();
    applyTransforms();

    if (!reducedMotion) {
      attachPointerListeners();
    }

    return () => {
      disposed = true;
      stopFrame();
      resizeObserver.disconnect();
      motionQuery.removeEventListener("change", handleMotionChange);
      detachPointerListeners();
    };
  }, []);

  return (
    <>
      <div ref={stageRef} className={s.stage}>
        <svg
          ref={glyphsRef}
          width={GLYPH_W}
          height={GLYPH_H}
          viewBox="0 0 488.8 289.6"
          fill="none"
          className={s.glyphs}
        >
          <defs>
            <linearGradient
              id={gradientId}
              x1="488.8"
              y1="0"
              x2="73.32"
              y2="333.04"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#73A6FF" />
              <stop offset="1" stopColor="#B9F302" />
            </linearGradient>
          </defs>
          <path d={GLYPHS_PATH} fill={`url(#${gradientId})`} />
        </svg>
      </div>

      <svg ref={eyesRef} width={111} height={89} viewBox="0 0 111 89" fill="none" className={s.eyes}>
        <path fill="#000" d={RIGHT_EYE_OUTLINE} />
        <path fill="#fff" d={RIGHT_EYE_FILL} />
        <path fill="#000" d={LEFT_EYE_OUTLINE} />
        <path fill="#fff" d={LEFT_EYE_FILL} />
      </svg>
    </>
  );
}
