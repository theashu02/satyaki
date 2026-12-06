"use client";

import { Download } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { downloadTextFile } from "@/lib/gemini/download";
import type { GeminiGeneratedVisual } from "@/types/gemini";

function resolveCssColor(colorValue: string): string {
  if (!colorValue.startsWith("var(") || typeof window === "undefined") {
    return colorValue;
  }
  const varName = colorValue.slice(4, -1).trim();
  return (
    getComputedStyle(document.documentElement)
      .getPropertyValue(varName)
      .trim() || colorValue
  );
}

export function GeneratedVisualCard({
  visual,
}: {
  visual: GeminiGeneratedVisual;
}) {
  const [c1, c2, c3] = visual.palette;

  const handleDownloadSvg = () => {
    const r1 = resolveCssColor(c1);
    const r2 = resolveCssColor(c2);
    const r3 = resolveCssColor(c3);
    const hl = resolveCssColor("var(--gemini-art-highlight)");
    const hill = resolveCssColor("var(--gemini-art-hill-a)");
    const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${r1}"/><stop offset="55%" stop-color="${r2}"/><stop offset="100%" stop-color="${r3}"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><circle cx="600" cy="120" r="90" fill="${hl}"/><path d="M0 320 Q220 220 440 310 T800 280 L800 450 L0 450 Z" fill="${hill}"/></svg>`;
    downloadTextFile("gemini-visual.svg", svgMarkup, "image/svg+xml");
  };

  return (
    <div className="mb-3 max-w-md overflow-hidden rounded-3xl border border-gemini-border bg-gemini-surface">
      <div className="relative aspect-video w-full overflow-hidden">
        <svg
          viewBox="0 0 800 450"
          className="h-full w-full object-cover"
          aria-label={visual.title}
        >
          <defs>
            <linearGradient id="gemini-art-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c1} />
              <stop offset="55%" stopColor={c2} />
              <stop offset="100%" stopColor={c3} />
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="url(#gemini-art-bg)" />
          <circle cx="590" cy="125" r="88" fill="var(--gemini-art-highlight)" />
          <circle cx="210" cy="190" r="140" fill="var(--gemini-art-glow)" />
          <path
            d="M0 320 Q220 230 440 308 T800 275 L800 450 L0 450 Z"
            fill="var(--gemini-art-hill-a)"
          />
          <path
            d="M0 365 Q280 295 520 355 T800 340 L800 450 L0 450 Z"
            fill="var(--gemini-art-hill-b)"
          />
        </svg>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleDownloadSvg}
                aria-label="Download artwork"
                className="absolute right-3 top-3 size-9 rounded-full bg-gemini-overlay-btn text-gemini-on-brand backdrop-blur-sm hover:bg-gemini-overlay-btn-hover hover:text-gemini-on-brand"
              >
                <Download className="size-4" />
              </Button>
            }
          />
          <TooltipContent>Download artwork</TooltipContent>
        </Tooltip>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs text-gemini-text-muted">
        <span className="truncate font-medium text-gemini-text">
          {visual.title}
        </span>
        <Badge
          variant="secondary"
          className="shrink-0 bg-gemini-surface-hover text-[11px]"
        >
          {visual.aspectRatio}
        </Badge>
      </div>
    </div>
  );
}
