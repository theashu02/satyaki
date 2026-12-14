"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Sparkles } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { cn } from "@repo/ui/utils";
import {
  useCarouselMomentum,
  type CarouselScrollProgress,
} from "@/hooks/images/useCarouselMomentum";
import { CardMotifArt } from "./cardMotifArt";
import type { CursorUniformState } from "./shaders/endCard";
import { MediaGenEndCardShader } from "./mediaGenEndCardShader";
import {
  DEFAULT_IMAGE_MESH_PALETTE,
  getTemplatesForCategory,
  IMAGE_TEMPLATE_CATEGORIES,
  type ImageInspirationCard,
  type ImageMeshPalette,
  type ImageTemplateCategory,
} from "./imageTemplates";

interface ImageZeroStateViewProps {
  selectedTemplateId: string | null;
  hasUploadedAttachment: boolean;
  onAttachFiles: (files: FileList | File[]) => void;
  onSelectTemplate: (card: ImageInspirationCard) => void;
  onClearTemplateSelection?: () => void;
  onScrollBlend?: (
    leftPalette: ImageMeshPalette,
    rightPalette: ImageMeshPalette,
    weight: number,
  ) => void;
}

export function ImageZeroStateView({
  selectedTemplateId,
  hasUploadedAttachment,
  onAttachFiles,
  onSelectTemplate,
  onClearTemplateSelection,
  onScrollBlend,
}: ImageZeroStateViewProps) {
  const [activeCategory, setActiveCategory] =
    useState<ImageTemplateCategory>("featured");
  const [isCardDragging, setIsCardDragging] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const startCardIconRef = useRef<HTMLSpanElement>(null);
  const shaderPointerRef = useRef<CursorUniformState>({
    uvX: 0.5,
    uvY: 0.4,
    velX: 0,
    velY: 0,
    presence: 0,
  });

  const visibleCards = useMemo(
    () => getTemplatesForCategory(activeCategory),
    [activeCategory],
  );
  const palettes = useMemo<ImageMeshPalette[]>(
    () => [
      DEFAULT_IMAGE_MESH_PALETTE,
      ...visibleCards.map((card) => card.meshPalette),
    ],
    [visibleCards],
  );

  const palettesRef = useRef(palettes);
  const onScrollBlendRef = useRef(onScrollBlend);

  useEffect(() => {
    palettesRef.current = palettes;
    onScrollBlendRef.current = onScrollBlend;
  }, [palettes, onScrollBlend]);

  const handleScrollProgress = useCallback(
    ({ leftIndex, rightIndex, weight }: CarouselScrollProgress) => {
      const list = palettesRef.current;
      const leftPalette = list[leftIndex] ?? DEFAULT_IMAGE_MESH_PALETTE;
      const rightPalette = list[rightIndex] ?? leftPalette;
      onScrollBlendRef.current?.(leftPalette, rightPalette, weight);
    },
    [],
  );

  const {
    trackRef,
    contentRef,
    centeredIndex,
    scrollToIndex,
    canScrollPrev,
    canScrollNext,
  } = useCarouselMomentum({
    itemCount: 1 + visibleCards.length,
    onScrollProgress: handleScrollProgress,
  });

  useEffect(() => {
    scrollToIndex(0, "instant");
    onScrollBlendRef.current?.(
      DEFAULT_IMAGE_MESH_PALETTE,
      DEFAULT_IMAGE_MESH_PALETTE,
      0,
    );
  }, [activeCategory, scrollToIndex]);

  const handleTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollToIndex(centeredIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollToIndex(centeredIndex + 1);
    }
  };

  const handleCardPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nextX = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width),
    );
    const nextY = Math.min(
      1,
      Math.max(0, (event.clientY - rect.top) / rect.height),
    );
    const cur = shaderPointerRef.current;
    cur.velX = Math.max(-1, Math.min(1, (nextX - cur.uvX) * 18));
    cur.velY = Math.max(-1, Math.min(1, (nextY - cur.uvY) * 18));
    cur.uvX = nextX;
    cur.uvY = nextY;
    cur.presence = 1;
  };

  const handleCardPointerLeave = () => {
    shaderPointerRef.current.presence = 0;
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
      <Tabs
        value={activeCategory}
        onValueChange={(value) => {
          if (typeof value === "string") {
            setActiveCategory(value as ImageTemplateCategory);
          }
        }}
        className="w-full shrink-0 gap-0"
      >
        <TabsList
          variant="line"
          aria-label="Image prompt categories"
          className="no-scrollbar flex h-auto w-full shrink-0 items-center justify-start gap-2 overflow-x-auto rounded-none bg-transparent px-4 pb-1 pt-3.5 sm:justify-center sm:pb-1.5 sm:pt-4.5"
        >
          {IMAGE_TEMPLATE_CATEGORIES.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="relative h-auto flex-none shrink-0 rounded-full border-0 bg-transparent px-3 py-1.5 text-[14.5px] font-normal text-gemini-text-muted/60 transition-colors duration-150 after:hidden hover:text-gemini-text data-active:bg-transparent data-active:font-medium data-active:text-gemini-text data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-transparent motion-reduce:transition-none sm:text-[15px]"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Center Carousel Stage with Gemini center-focus scale, wing blur & edge mask */}
      <div className="image-carousel-stage group/carousel relative flex min-h-0 flex-1 items-center">
        <div
          ref={trackRef}
          onKeyDown={handleTrackKeyDown}
          aria-label="Image inspiration cards"
          className="image-carousel-track no-scrollbar"
        >
          <div ref={contentRef} className="image-carousel-content">
            {/* Card 0: Gemini frosted start card with orbital halftone shader */}
            <button
              type="button"
              onClick={() => {
                if (centeredIndex !== 0) {
                  scrollToIndex(0, "smooth");
                  onClearTemplateSelection?.();
                  return;
                }
                photoInputRef.current?.click();
              }}
              onPointerMove={handleCardPointerMove}
              onPointerLeave={handleCardPointerLeave}
              onDragOver={(event) => {
                event.preventDefault();
                setIsCardDragging(true);
              }}
              onDragLeave={() => setIsCardDragging(false)}
              onDrop={handleCardDrop}
              aria-label="Start with an idea or upload a photo"
              style={{ "--card-index": 0 } as React.CSSProperties}
              className={cn(
                "image-carousel-card media-gen-start-card group flex flex-col items-center justify-center overflow-hidden p-6 text-center text-gemini-text",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
                (isCardDragging || hasUploadedAttachment) &&
                  "ring-2 ring-gemini-accent/80",
              )}
            >
              <MediaGenEndCardShader
                active={
                  (centeredIndex === 0 && selectedTemplateId === null) ||
                  isCardDragging ||
                  hasUploadedAttachment
                }
                focusTargetRef={startCardIconRef}
                pointerRef={shaderPointerRef}
              />
              <div className="image-carousel-card-blur relative z-10 flex flex-col items-center">
                <span
                  ref={startCardIconRef}
                  className="mb-3.5 flex size-11.5 items-center justify-center rounded-full bg-black/8 p-2 text-gemini-text transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none dark:bg-white/12"
                >
                  <ImagePlus className="size-5" />
                </span>
                <h1 className="text-[19px] font-[470] leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[20px] sm:leading-6">
                  Start with an
                  <br />
                  idea or photo
                </h1>
                <p className="mt-2 max-w-50 text-[13px] font-normal leading-4.25 text-gemini-text-muted">
                  {hasUploadedAttachment
                    ? "Photo attached — add another or describe your edit below"
                    : "Describe what you'd like to see or drop in a photo"}
                </p>
              </div>
            </button>

            {/* Portrait Visual Template Cards — sharp & scaled when centered, small & blurred on wings */}
            {visibleCards.map((card, idx) => {
              const cardIndex = idx + 1;
              const isSelected = selectedTemplateId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    scrollToIndex(cardIndex, "smooth");
                    onSelectTemplate(card);
                  }}
                  style={{ "--card-index": cardIndex } as React.CSSProperties}
                  className={cn(
                    "image-carousel-card group overflow-hidden text-left text-white shadow-xl",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
                    isSelected && "ring-2 ring-gemini-accent",
                  )}
                >
                  <div
                    className={cn(
                      "image-carousel-card-blur absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[inherit] bg-linear-to-br p-5",
                      card.backdropClass,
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
                          {hasUploadedAttachment
                            ? "Restyle photo"
                            : "Try prompt"}
                        </span>
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop Carousel Navigation Arrows (step one card to center) */}
        {canScrollPrev ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => scrollToIndex(centeredIndex - 1)}
            aria-label="Previous image idea"
            className="absolute left-3 z-20 hidden size-9 rounded-full bg-gemini-surface-elevated/85 text-gemini-text opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 hover:bg-gemini-surface-hover focus-visible:opacity-100 group-hover/carousel:opacity-100 motion-reduce:transition-none lg:inline-flex"
          >
            <ChevronLeft className="size-4.5" />
          </Button>
        ) : null}
        {canScrollNext ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => scrollToIndex(centeredIndex + 1)}
            aria-label="Next image idea"
            className="absolute right-3 z-20 hidden size-9 rounded-full bg-gemini-surface-elevated/85 text-gemini-text opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 hover:bg-gemini-surface-hover focus-visible:opacity-100 group-hover/carousel:opacity-100 motion-reduce:transition-none lg:inline-flex"
          >
            <ChevronRight className="size-4.5" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
