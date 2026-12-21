import type { RgbTuple, VeilPalette } from "./types";

function parseColorToNormalizedRgb(
  input: string,
  fallback: RgbTuple,
): RgbTuple {
  const trimmed = input.trim();

  const hex6 = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (hex6?.[1]) {
    const n = Number.parseInt(hex6[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  const hex3 = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (hex3?.[1]) {
    const [r, g, b] = hex3[1]
      .split("")
      .map((ch) => Number.parseInt(ch + ch, 16) / 255);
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

export function readThemePalette(): VeilPalette {
  const root = document.documentElement;
  const isDark = root.classList.contains("dark");
  const styles = getComputedStyle(root);

  const blueVar = styles.getPropertyValue("--gemini-brand-blue");
  const purpleVar = styles.getPropertyValue("--gemini-brand-purple");
  const cyanVar = styles.getPropertyValue("--gemini-brand-cyan");
  const roseVar = styles.getPropertyValue("--gemini-brand-rose");
  const surfaceVar = styles.getPropertyValue("--gemini-surface").trim();

  const c0 = parseColorToNormalizedRgb(blueVar, [0.259, 0.522, 0.957]);
  const c1 = parseColorToNormalizedRgb(purpleVar, [0.608, 0.447, 0.796]);
  const c2 = parseColorToNormalizedRgb(cyanVar, [0.106, 0.631, 0.89]);
  const c3 = parseColorToNormalizedRgb(roseVar, [0.851, 0.396, 0.439]);

  if (isDark) {
    const baseRgb = parseColorToNormalizedRgb(
      surfaceVar,
      [0.086, 0.098, 0.133],
    );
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
      cloudsMidRgba: [
        rgbToCssRgba(c0, 0.14),
        rgbToCssRgba(c1, 0.14),
        rgbToCssRgba(c2, 0.14),
        rgbToCssRgba(c3, 0.14),
      ],
      sheenRgba: "rgba(255, 255, 255, 0.11)",
      sparkleRgba: "rgba(255, 255, 255, 0.86)",
    };
  }

  const baseRgb = parseColorToNormalizedRgb(surfaceVar, [0.933, 0.949, 0.984]);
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
    cloudsMidRgba: [
      rgbToCssRgba(c0, 0.14),
      rgbToCssRgba(c1, 0.14),
      rgbToCssRgba(c2, 0.14),
      rgbToCssRgba(c3, 0.14),
    ],
    sheenRgba: "rgba(255, 255, 255, 0.46)",
    sparkleRgba: "rgba(255, 255, 255, 0.94)",
  };
}
