"use client";

import { useCallback, useMemo, useRef, type DragEvent } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Sparkles } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { ImageStudioCategory } from "@/hooks/imageStudioState";

export const IMAGE_STUDIO_CATEGORIES: ReadonlyArray<{
  id: ImageStudioCategory;
  label: string;
}> = [
  { id: "featured", label: "Featured" },
  { id: "restyle", label: "Restyle" },
  { id: "design", label: "Design" },
  { id: "visualise", label: "Visualise" },
  { id: "creators", label: "By creators" },
];

export interface ImageStudioPreset {
  id: string;
  title: string;
  handle: string;
  creatorName?: string;
  creatorInitials?: string;
  categories: readonly ImageStudioCategory[];
  instruction: string;
  suggestedPrompt: string;
  gradientClass: string;
  accentStops: [string, string, string];
  meshColors: [string, string, string];
  pattern: "grid" | "rays" | "flash" | "chrome" | "poster" | "frost" | "botanical";
}

export const DEFAULT_STUDIO_MESH: [string, string, string] = [
  "rgba(138, 180, 248, 0.22)",
  "rgba(197, 138, 249, 0.14)",
  "rgba(27, 161, 227, 0.08)",
];

export const IMAGE_STUDIO_PRESETS: readonly ImageStudioPreset[] = [
  {
    id: "king-poster",
    title: "KING movie poster",
    handle: "@kingmovieposter",
    creatorName: "World of KING",
    creatorInitials: "WK",
    categories: ["featured", "creators", "design"],
    instruction:
      "Dramatic cinema key-art poster with towering city billboards, warm amber-gold rim light, and bold crimson title framing.",
    suggestedPrompt:
      "Transform the subject into a dramatic neon-lit cinema poster in a rain-slicked metropolis at night",
    gradientClass: "from-amber-950 via-stone-900 to-red-950",
    accentStops: ["#f59e0b", "#ef4444", "#1c1917"],
    meshColors: [
      "rgba(245, 158, 11, 0.24)",
      "rgba(220, 38, 38, 0.18)",
      "rgba(28, 25, 23, 0.28)",
    ],
    pattern: "poster",
  },
  {
    id: "inversion-grid",
    title: "Inversion grid",
    handle: "@inversiongrid",
    creatorName: "Don Toliver",
    creatorInitials: "DT",
    categories: ["featured", "restyle", "creators"],
    instruction:
      "2x2 monochrome xerox negative quadrant grid with subtle halftone grain, registration crosshairs, and cool sage-slate shadows.",
    suggestedPrompt:
      "Restyle into a high-contrast monochrome 2x2 negative contact sheet with subtle film grid markers",
    gradientClass: "from-slate-800 via-zinc-900 to-stone-950",
    accentStops: ["#86b3ba", "#577068", "#1c1e1e"],
    meshColors: [
      "rgba(134, 179, 186, 0.28)",
      "rgba(87, 112, 104, 0.20)",
      "rgba(241, 241, 241, 0.10)",
    ],
    pattern: "grid",
  },
  {
    id: "bloom",
    title: "Bloom",
    handle: "@bloom",
    creatorName: "Shawna X",
    creatorInitials: "SX",
    categories: ["featured", "restyle", "creators"],
    instruction:
      "Sunburst backlit silhouette radiating prismatic coral, violet, and cyan light beams with soft dreamy bloom halation.",
    suggestedPrompt:
      "Silhouette portrait framed by iridescent sunburst light beams over a shimmering prism horizon",
    gradientClass: "from-indigo-950 via-fuchsia-950 to-orange-950",
    accentStops: ["#ec4899", "#38bdf8", "#f97316"],
    meshColors: [
      "rgba(217, 101, 112, 0.26)",
      "rgba(155, 114, 203, 0.20)",
      "rgba(249, 171, 0, 0.12)",
    ],
    pattern: "rays",
  },
  {
    id: "direct-flash",
    title: "Direct flash",
    handle: "@directflash",
    categories: ["featured", "restyle"],
    instruction:
      "Crisp 35mm on-camera flash candid aesthetic, deep midnight falloff background, tactile film grain, authentic contrast.",
    suggestedPrompt:
      "35mm direct-flash editorial candid at night with rich film texture and crisp foreground focus",
    gradientClass: "from-emerald-950 via-neutral-900 to-stone-950",
    accentStops: ["#34d399", "#f8fafc", "#18181b"],
    meshColors: [
      "rgba(52, 211, 153, 0.20)",
      "rgba(248, 250, 252, 0.10)",
      "rgba(24, 24, 27, 0.25)",
    ],
    pattern: "flash",
  },
  {
    id: "sculptural-type",
    title: "Sculptural type",
    handle: "@sculpturaltype",
    categories: ["featured", "design"],
    instruction:
      "Brushed chrome and liquid glass 3D typographic poster with crisp specular caustics and editorial Swiss grid balance.",
    suggestedPrompt:
      "Create a minimalist sculptural 3D chrome poster artwork with sweeping liquid metal ribbons",
    gradientClass: "from-blue-950 via-indigo-950 to-slate-950",
    accentStops: ["#60a5fa", "#c084fc", "#0f172a"],
    meshColors: [
      "rgba(96, 165, 250, 0.28)",
      "rgba(192, 132, 252, 0.18)",
      "rgba(15, 23, 42, 0.24)",
    ],
    pattern: "chrome",
  },
  {
    id: "velvet-frost",
    title: "Velvet frost",
    handle: "@velvetfrost",
    categories: ["visualise", "featured"],
    instruction:
      "Studio product photography inside frosted translucent ice with soft rim lighting, micro water droplets, and serene depth.",
    suggestedPrompt:
      "Visualise an artisanal glass bottle emerging through sculpted velvet frost under cool studio light",
    gradientClass: "from-cyan-950 via-sky-950 to-slate-950",
    accentStops: ["#67e8f9", "#93c5fd", "#082f49"],
    meshColors: [
      "rgba(103, 232, 249, 0.26)",
      "rgba(147, 197, 253, 0.18)",
      "rgba(8, 47, 73, 0.24)",
    ],
    pattern: "frost",
  },
  {
    id: "cyanotype",
    title: "Cyanotype",
    handle: "@cyanotype",
    creatorName: "Katharine T Jacobs",
    creatorInitials: "KJ",
    categories: ["restyle", "creators", "visualise"],
    instruction:
      "Prussian blue botanical sun-print photogram on deckled fine-art cotton paper with delicate white silhouettes.",
    suggestedPrompt:
      "Create a delicate Prussian blue cyanotype botanical composition with translucent fern silhouettes",
    gradientClass: "from-sky-950 via-blue-950 to-indigo-950",
    accentStops: ["#38bdf8", "#1d4ed8", "#172554"],
    meshColors: [
      "rgba(56, 189, 248, 0.26)",
      "rgba(37, 99, 235, 0.20)",
      "rgba(23, 37, 84, 0.24)",
    ],
    pattern: "botanical",
  },
];

export function getPresetMeshColors(presetId: string): [string, string, string] {
  const match = IMAGE_STUDIO_PRESETS.find((item) => item.id === presetId);
  return match?.meshColors ?? DEFAULT_STUDIO_MESH;
}

function PresetVisualArtwork({ preset }: { preset: ImageStudioPreset }) {
  const [c1, c2, c3] = preset.accentStops;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-0 bg-linear-to-br transition-transform duration-500 group-hover/card:scale-[1.03]",
        preset.gradientClass,
      )}
    >
      <div
        className="absolute inset-0 opacity-85"
        style={{
          background: `radial-gradient(85% 65% at 50% 35%, ${c1}55 0%, ${c2}30 48%, ${c3}00 100%)`,
        }}
      />

      {preset.pattern === "grid" ? (
        <div
          className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1.5 p-5 opacity-75"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)",
            backgroundSize: "50% 50%",
          }}
        >
          {[0, 1, 2, 3].map((quadrant) => (
            <div
              key={quadrant}
              className="rounded-xl border border-white/15 bg-linear-to-br from-white/18 to-black/45"
            />
          ))}
        </div>
      ) : null}

      {preset.pattern === "rays" ? (
        <div
          className="absolute inset-0 opacity-65"
          style={{
            background: `repeating-conic-gradient(from 0deg at 50% 52%, ${c1}44 0deg 14deg, transparent 14deg 28deg)`,
          }}
        />
      ) : null}

      {preset.pattern === "poster" ? (
        <div className="absolute inset-x-8 inset-y-10 flex flex-col justify-between rounded-2xl border border-amber-300/25 bg-black/35 p-4 backdrop-blur-[2px]">
          <div className="mx-auto size-24 rounded-full bg-linear-to-b from-amber-300/60 via-orange-500/35 to-transparent blur-[1px]" />
          <div className="h-3 w-2/3 self-center rounded-full bg-red-500/75 blur-[0.5px]" />
        </div>
      ) : null}

      {preset.pattern === "flash" ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 46% 42%, rgba(255,255,255,0.45) 0%, rgba(52,211,153,0.18) 28%, transparent 62%)",
          }}
        />
      ) : null}

      {preset.pattern === "chrome" ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="size-36 rotate-12 rounded-[36px] border border-white/30 bg-linear-to-tr from-white/35 via-sky-300/20 to-purple-400/30 shadow-2xl backdrop-blur-sm" />
        </div>
      ) : null}

      {preset.pattern === "frost" ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="size-40 rounded-full border border-cyan-100/30 bg-linear-to-b from-cyan-100/30 to-sky-500/10 backdrop-blur-md" />
        </div>
      ) : null}

      {preset.pattern === "botanical" ? (
        <div className="absolute inset-0 flex items-center justify-center opacity-80">
          <Sparkles className="size-28 text-sky-100/45" strokeWidth={1.1} />
        </div>
      ) : null}
    </div>
  );
}

interface ImageStudioCarouselProps {
  category: ImageStudioCategory;
  selectedPresetId: string;
  onSelectStart: () => void;
  onSelectPreset: (preset: ImageStudioPreset) => void;
  onDropFile: (file: File) => void;
  onUploadClick: () => void;
}

export function ImageStudioCarousel({
  category,
  selectedPresetId,
  onSelectStart,
  onSelectPreset,
  onDropFile,
  onUploadClick,
}: ImageStudioCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const visiblePresets = useMemo(
    () =>
      category === "featured"
        ? IMAGE_STUDIO_PRESETS
        : IMAGE_STUDIO_PRESETS.filter((preset) =>
            preset.categories.includes(category),
          ),
    [category],
  );

  const centerCardById = useCallback((cardElement: HTMLElement | null) => {
    cardElement?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, []);

  const scrollCarousel = useCallback((direction: "prev" | "next") => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.round(el.clientWidth * 0.45);
    el.scrollBy({
      left: direction === "next" ? step : -step,
      behavior: "smooth",
    });
  }, []);

  const handleCardDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      const file = event.dataTransfer.files?.[0];
      if (file) {
        onDropFile(file);
      }
    },
    [onDropFile],
  );

  const isStartSelected = selectedPresetId === "start";
  const isCustomSelected = selectedPresetId === "custom-style";

  return (
    <section
      aria-label="Image inspiration templates"
      className="relative flex w-full flex-1 items-center overflow-hidden"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Scroll templates left"
        onClick={() => scrollCarousel("prev")}
        className="absolute left-3 z-20 hidden size-10 rounded-full border border-gemini-border/60 bg-gemini-surface-elevated/70 text-gemini-text backdrop-blur-md hover:bg-gemini-surface md:flex"
      >
        <ChevronLeft className="size-5" />
      </Button>

      <div
        ref={scrollerRef}
        role="radiogroup"
        aria-label="Image creation starting points"
        className="no-scrollbar flex w-full snap-x snap-mandatory items-center gap-5 overflow-x-auto px-[calc(50%-132px)] py-6 sm:gap-7 sm:px-[calc(50%-164px)] md:gap-9 md:px-[calc(50%-178px)]"
      >
        {/* Start with an idea or photo card */}
        <button
          type="button"
          role="radio"
          aria-checked={isStartSelected}
          onClick={(event) => {
            centerCardById(event.currentTarget);
            onSelectStart();
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleCardDrop}
          className={cn(
            "group/start relative flex aspect-3/4 w-66 shrink-0 snap-center flex-col items-center justify-center overflow-hidden rounded-[34px] border border-gemini-border/60 bg-gemini-surface/65 p-6 text-center backdrop-blur-xl transition-all duration-300 sm:w-82 sm:rounded-[40px] md:w-89",
            isStartSelected
              ? "scale-100 opacity-100 shadow-2xl"
              : "scale-[0.93] opacity-60 hover:opacity-85",
          )}
        >
          {/* Ambient radial dot shader inspired by Gemini start card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-linear-to-b from-gemini-surface-elevated/30 via-gemini-brand-blue/10 to-gemini-brand-blue/25"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 opacity-35"
            style={{
              backgroundImage:
                "radial-gradient(circle, currentColor 1px, transparent 1px)",
              backgroundSize: "9px 9px",
              maskImage:
                "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 100%)",
            }}
          />

          <span
            onClick={(event) => {
              event.stopPropagation();
              onUploadClick();
            }}
            role="presentation"
            className="relative z-10 mb-3 flex size-10 items-center justify-center rounded-full bg-foreground/10 text-gemini-text transition-colors group-hover/start:bg-foreground/15"
          >
            <ImagePlus className="size-5" />
          </span>

          <span className="relative z-10 max-w-52 text-[20px] font-medium leading-6 text-gemini-text">
            Start with an idea or photo
          </span>
          <span className="relative z-10 mt-1.5 max-w-52 text-[13px] leading-[1.35] text-gemini-text-muted">
            Describe what you&apos;d like to see or drop in a photo
          </span>
        </button>

        {/* Curated Style Preset Cards */}
        {visiblePresets.map((preset) => {
          const isSelected = selectedPresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={(event) => {
                centerCardById(event.currentTarget);
                onSelectPreset(preset);
              }}
              className={cn(
                "group/card relative flex aspect-3/4 w-66 shrink-0 snap-center flex-col justify-between overflow-hidden rounded-[34px] text-left transition-all duration-300 sm:w-82 sm:rounded-[40px] md:w-89",
                isSelected
                  ? "scale-100 opacity-100 shadow-2xl ring-1 ring-white/25"
                  : "scale-[0.93] opacity-60 hover:opacity-90",
              )}
            >
              <PresetVisualArtwork preset={preset} />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-black/45 to-transparent"
              />

              <div className="relative z-10 p-5">
                {preset.creatorName ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-black/30 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                    <span className="flex size-5 items-center justify-center rounded-full bg-white/20 text-[10px] font-semibold">
                      {preset.creatorInitials ?? preset.creatorName[0]}
                    </span>
                    <span>{preset.creatorName}</span>
                  </span>
                ) : null}
              </div>

              <div className="relative z-10 bg-linear-to-t from-black/75 via-black/35 to-transparent p-6 pt-12 text-white">
                <span className="block text-[17px] font-medium leading-tight">
                  {preset.title}
                </span>
                <span className="mt-0.5 block text-xs text-white/75">
                  {preset.handle}
                </span>
              </div>
            </button>
          );
        })}

        {/* Create your own style card */}
        <button
          type="button"
          role="radio"
          aria-checked={isCustomSelected}
          onClick={(event) => {
            centerCardById(event.currentTarget);
            onUploadClick();
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleCardDrop}
          className={cn(
            "relative flex aspect-3/4 w-66 shrink-0 snap-center flex-col items-center justify-center overflow-hidden rounded-[34px] border border-gemini-border/60 bg-gemini-surface/55 p-6 text-center backdrop-blur-xl transition-all duration-300 sm:w-82 sm:rounded-[40px] md:w-89",
            isCustomSelected
              ? "scale-100 opacity-100 shadow-2xl"
              : "scale-[0.93] opacity-55 hover:opacity-85",
          )}
        >
          <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-foreground/10 text-gemini-text">
            <Sparkles className="size-5" />
          </span>
          <span className="max-w-52 text-[20px] font-medium leading-6 text-gemini-text">
            Create your own style
          </span>
          <span className="mt-1.5 max-w-52 text-[13px] leading-[1.35] text-gemini-text-muted">
            Describe your style or drop in a reference photo
          </span>
        </button>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Scroll templates right"
        onClick={() => scrollCarousel("next")}
        className="absolute right-3 z-20 hidden size-10 rounded-full border border-gemini-border/60 bg-gemini-surface-elevated/70 text-gemini-text backdrop-blur-md hover:bg-gemini-surface md:flex"
      >
        <ChevronRight className="size-5" />
      </Button>
    </section>
  );
}
