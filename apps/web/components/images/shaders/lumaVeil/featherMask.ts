import type { CSSProperties } from "react";

export const DEFAULT_CORNER_PX = 99;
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

export function buildFeatheredMaskStyle(cornerPx: number): CSSProperties {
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

export function applyFeatheredMask(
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
  canvas.style.setProperty(
    "-webkit-mask-image",
    String(mask.WebkitMaskImage ?? ""),
  );
  canvas.style.maskPosition = String(mask.maskPosition ?? "");
  canvas.style.setProperty(
    "-webkit-mask-position",
    String(mask.WebkitMaskPosition ?? ""),
  );
  canvas.style.maskSize = String(mask.maskSize ?? "");
  canvas.style.setProperty(
    "-webkit-mask-size",
    String(mask.WebkitMaskSize ?? ""),
  );
}
