"use client";

import { useRef, useState, type DragEvent } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Sparkles } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import {
  getTemplatesForCategory,
  IMAGE_TEMPLATE_CATEGORIES,
  type ImageInspirationCard,
  type ImageTemplateCategory,
} from "./imageTemplates";

interface ImageZeroStateViewProps {
  selectedTemplateId: string | null;
  hasUploadedAttachment: boolean;
  onAttachFiles: (files: FileList | File[]) => void;
  onSelectTemplate: (card: ImageInspirationCard) => void;
}

function CardMotifArt({ card }: { card: ImageInspirationCard }) {
  switch (card.motif) {
    case "poster":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute inset-x-7 top-12 bottom-16 rounded-xl border border-amber-400/35 bg-linear-to-b from-amber-500/20 via-orange-600/15 to-transparent" />
          <div className="absolute left-1/2 top-16 size-24 -translate-x-1/2 rounded-full bg-amber-400/25 blur-xl" />
          <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-lg font-bold tracking-[0.2em] text-amber-200/75">
            CINEMA
          </span>
        </div>
      );
    case "grid":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 grid grid-cols-2 grid-rows-2 gap-1.5 opacity-60"
        >
          <div className="rounded-lg bg-white/15" />
          <div className="rounded-lg bg-white/8" />
          <div className="rounded-lg bg-white/8" />
          <div className="rounded-lg bg-white/15" />
        </div>
      );
    case "bloom":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            className="absolute inset-0 opacity-45"
            style={{
              backgroundImage:
                "repeating-conic-gradient(from 0deg at 50% 42%, rgba(251,146,60,0.28) 0deg 12deg, transparent 12deg 24deg)",
            }}
          />
          <div className="absolute bottom-0 inset-x-0 h-20 bg-linear-to-t from-sky-500/25 to-transparent" />
        </div>
      );
    case "flash":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute left-1/2 top-1/3 size-28 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/25 blur-xl" />
          <div className="absolute left-1/2 top-1/3 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/35 bg-white/15" />
        </div>
      );
    case "typographic":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-5 flex flex-col justify-center gap-2 opacity-75"
        >
          <div className="h-14 w-14 rounded-full bg-blue-300/35" />
          <div className="h-3 w-4/5 rounded-full bg-white/30" />
          <div className="h-3 w-3/5 rounded-full bg-white/20" />
        </div>
      );
    case "ceramic":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div className="h-24 w-16 rounded-t-3xl rounded-b-xl border border-amber-200/30 bg-linear-to-b from-amber-100/25 to-amber-900/20 shadow-lg" />
        </div>
      );
    case "atrium":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-5 rounded-t-full border border-emerald-300/30 bg-linear-to-b from-emerald-300/20 to-transparent"
        />
      );
    case "isometric":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div className="size-20 rotate-45 rounded-2xl border border-violet-300/35 bg-violet-400/20 shadow-md" />
        </div>
      );
  }
}

export function ImageZeroStateView({
  selectedTemplateId,
  hasUploadedAttachment,
  onAttachFiles,
  onSelectTemplate,
}: ImageZeroStateViewProps) {
  const [activeCategory, setActiveCategory] =
    useState<ImageTemplateCategory>("featured");
  const [isCardDragging, setIsCardDragging] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const visibleCards = getTemplatesForCategory(activeCategory);

  const scrollCarouselBy = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const handleCardDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setIsCardDragging(false);
    if (event.dataTransfer.files?.length) {
      onAttachFiles(event.dataTransfer.files);
    }
  };

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) {
            onAttachFiles(event.target.files);
          }
          event.target.value = "";
        }}
      />

      {/* Category Filter Tabs matching Gemini /image top strip */}
      <nav
        aria-label="Image prompt categories"
        className="no-scrollbar flex shrink-0 items-center justify-start gap-2 overflow-x-auto px-4 pb-1 pt-3.5 sm:justify-center sm:pb-1.5 sm:pt-4.5"
      >
        {IMAGE_TEMPLATE_CATEGORIES.map((tab) => {
          const selected = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setActiveCategory(tab.id)}
              className={cn(
                "relative shrink-0 rounded-full px-3 py-1.5 text-[14.5px] transition-colors duration-150 motion-reduce:transition-none sm:text-[15px]",
                selected
                  ? "font-medium text-gemini-text"
                  : "font-normal text-gemini-text-muted/60 hover:text-gemini-text",
              )}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Center Carousel Stage */}
      <div className="group/carousel relative flex min-h-0 flex-1 items-center overflow-y-auto">
        <div
          ref={scrollerRef}
          className="no-scrollbar w-full snap-x snap-mandatory overflow-x-auto py-2 sm:py-4"
        >
          <div className="flex w-max min-w-full items-center gap-4 pl-[max(1.25rem,calc(50%-112px))] pr-5 sm:gap-5 md:pl-[max(1.5rem,calc(50%-160px))] md:pr-14">
            {/* Borderless translucent drop-zone hero centered in available workspace */}
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setIsCardDragging(true);
              }}
              onDragLeave={() => setIsCardDragging(false)}
              onDrop={handleCardDrop}
              aria-label="Start with an idea or upload a photo"
              className={cn(
                "group relative flex h-68 w-56 shrink-0 snap-center flex-col items-center justify-center overflow-hidden rounded-[36px] p-6 text-center transition-[background-color,box-shadow,transform] duration-200 motion-reduce:transition-none sm:h-96 sm:w-80 sm:rounded-[40px]",
                "bg-transparent text-gemini-text hover:bg-white/[0.04] focus-visible:bg-white/[0.04]",
                (isCardDragging || hasUploadedAttachment) &&
                  "bg-white/[0.06] ring-2 ring-gemini-accent/80",
              )}
            >
              {/* Soft hover/drag dot-matrix sheen without heavy box border */}
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none",
                  isCardDragging || hasUploadedAttachment
                    ? "opacity-20"
                    : "opacity-0 group-hover:opacity-15",
                )}
                style={{
                  backgroundImage:
                    "radial-gradient(currentColor 0.85px, transparent 0.85px)",
                  backgroundSize: "11px 11px",
                  maskImage:
                    "radial-gradient(circle at 50% 45%, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.95) 75%)",
                }}
              />
              <span className="relative mb-3.5 flex size-10 items-center justify-center rounded-full bg-white/[0.09] text-gemini-text backdrop-blur-sm transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none">
                <ImagePlus className="size-4.5" />
              </span>
              <h1 className="relative text-[19px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[20px]">
                Start with an
                <br />
                idea or photo
              </h1>
              <p className="relative mt-2 max-w-48 text-[13px] leading-[1.4] text-gemini-text-muted/85">
                {hasUploadedAttachment
                  ? "Photo attached — add another or describe your edit below"
                  : "Describe what you'd like to see or drop in a photo"}
              </p>
            </button>

            {/* Portrait Visual Template Cards matching Gemini 3:4 proportions */}
            {visibleCards.map((card) => {
              const isSelected = selectedTemplateId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onSelectTemplate(card)}
                  className={cn(
                    "group relative flex h-68 w-56 shrink-0 snap-center flex-col justify-between overflow-hidden rounded-[32px] bg-linear-to-br p-5 text-left text-white shadow-lg transition-transform duration-200 motion-reduce:transition-none sm:h-96 sm:w-72 sm:rounded-[38px]",
                    card.backdropClass,
                    "hover:scale-[1.01]",
                    isSelected ? "ring-2 ring-gemini-accent" : "ring-0",
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundImage: card.accentGradient }}
                  />
                  <CardMotifArt card={card} />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-black/80 via-black/35 to-transparent"
                  />

                  {/* Top creator badge */}
                  <div className="relative z-10 flex items-center gap-2">
                    <span
                      className={cn(
                        "flex size-5.5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                        card.badgeBg,
                      )}
                    >
                      {card.creator.slice(0, 1)}
                    </span>
                    <span className="truncate text-[13px] font-medium text-white/90 drop-shadow-xs">
                      {card.creator}
                    </span>
                  </div>

                  {/* Bottom title + subtle action cue */}
                  <div className="relative z-10 space-y-1">
                    <p className="text-[15px] font-medium leading-snug text-white drop-shadow-xs">
                      {card.title}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/75 opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none">
                      <Sparkles className="size-3" />
                      <span>
                        {hasUploadedAttachment ? "Restyle photo" : "Try prompt"}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop Carousel Navigation Arrows (subtle edge reveal on hover/focus) */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => scrollCarouselBy(-320)}
          aria-label="Previous image ideas"
          className="absolute left-3 z-20 hidden size-9 rounded-full bg-gemini-surface-elevated/85 text-gemini-text opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 hover:bg-gemini-surface-hover focus-visible:opacity-100 group-hover/carousel:opacity-100 motion-reduce:transition-none lg:inline-flex"
        >
          <ChevronLeft className="size-4.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => scrollCarouselBy(320)}
          aria-label="Next image ideas"
          className="absolute right-3 z-20 hidden size-9 rounded-full bg-gemini-surface-elevated/85 text-gemini-text opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 hover:bg-gemini-surface-hover focus-visible:opacity-100 group-hover/carousel:opacity-100 motion-reduce:transition-none lg:inline-flex"
        >
          <ChevronRight className="size-4.5" />
        </Button>
      </div>
    </div>
  );
}
