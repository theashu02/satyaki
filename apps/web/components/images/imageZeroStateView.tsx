"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  History,
  ImagePlus,
  Menu,
  Sparkles,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import {
  useCarouselMomentum,
  type CarouselScrollProgress,
} from "@/hooks";
import { ImageActionCard } from "./imageActionCard";
import { ImageTemplateCard } from "./imageTemplateCard";
import {
  DEFAULT_IMAGE_MESH_PALETTE,
  IMAGE_TEMPLATE_CATEGORIES,
  type ImageInspirationCard,
  type ImageMeshPalette,
  type ImageTemplateCategory,
  type ImageTemplateCategoryTab,
} from "./imageTemplates";

interface ImageZeroStateViewProps {
  categories?: readonly ImageTemplateCategoryTab[];
  defaultPalette?: ImageMeshPalette;
  activeCategory: ImageTemplateCategory | null;
  visibleCards: readonly ImageInspirationCard[];
  initialCardId?: string | null;
  selectedTemplateId: string | null;
  hasUploadedAttachment: boolean;
  onCategoryChange: (category: ImageTemplateCategory | null) => void;
  onAttachFiles: (files: FileList | File[]) => void;
  onSelectTemplate: (card: ImageInspirationCard) => void;
  onClearTemplateSelection?: () => void;
  onOpenMobileSidebar: () => void;
  onOpenHistory: () => void;
  onScrollBlend?: (
    leftPalette: ImageMeshPalette,
    rightPalette: ImageMeshPalette,
    weight: number,
  ) => void;
}

export function ImageZeroStateView({
  categories = IMAGE_TEMPLATE_CATEGORIES,
  defaultPalette = DEFAULT_IMAGE_MESH_PALETTE,
  activeCategory,
  visibleCards,
  initialCardId = null,
  selectedTemplateId,
  hasUploadedAttachment,
  onCategoryChange,
  onAttachFiles,
  onSelectTemplate,
  onClearTemplateSelection,
  onOpenMobileSidebar,
  onOpenHistory,
  onScrollBlend,
}: ImageZeroStateViewProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const initialAlignedRef = useRef(false);
  const prevCategoryRef = useRef<ImageTemplateCategory | null | undefined>(
    undefined,
  );

  // [Start card (0), ...visibleCards (1..N), End "Create your own style" card (N+1)]
  const totalItems = visibleCards.length + 2;
  const endCardIndex = totalItems - 1;

  const palettes = useMemo<ImageMeshPalette[]>(
    () => [
      defaultPalette,
      ...visibleCards.map((card) => card.meshPalette),
      defaultPalette,
    ],
    [defaultPalette, visibleCards],
  );

  const palettesRef = useRef(palettes);
  const defaultPaletteRef = useRef(defaultPalette);
  const onScrollBlendRef = useRef(onScrollBlend);

  useEffect(() => {
    palettesRef.current = palettes;
    defaultPaletteRef.current = defaultPalette;
    onScrollBlendRef.current = onScrollBlend;
  }, [defaultPalette, palettes, onScrollBlend]);

  const handleScrollProgress = useCallback(
    ({ leftIndex, rightIndex, weight }: CarouselScrollProgress) => {
      const list = palettesRef.current;
      const fallbackPalette = defaultPaletteRef.current;
      const leftPalette = list[leftIndex] ?? fallbackPalette;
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
    itemCount: totalItems,
    onScrollProgress: handleScrollProgress,
  });

  useEffect(() => {
    const isInitialMount = !initialAlignedRef.current;
    const categoryChanged = prevCategoryRef.current !== activeCategory;
    if (!isInitialMount && !categoryChanged) return;

    initialAlignedRef.current = true;
    prevCategoryRef.current = activeCategory;

    let targetIndex = 0;
    if (isInitialMount && initialCardId) {
      const deepLinkIdx = visibleCards.findIndex(
        (card) => card.id === initialCardId,
      );
      if (deepLinkIdx !== -1) {
        targetIndex = deepLinkIdx + 1;
      }
    } else if (activeCategory === null && visibleCards.length > 2) {
      // Match Gemini landing: center mid-deck so both left and right wings show rich artwork.
      targetIndex = Math.floor(visibleCards.length / 2) + 1;
    } else if (visibleCards.length > 0) {
      // Match Gemini filtered view: center first card so start-card peeks on the left.
      targetIndex = 1;
    }

    scrollToIndex(targetIndex, "instant");
    const targetPalette = palettes[targetIndex] ?? defaultPalette;
    onScrollBlendRef.current?.(targetPalette, targetPalette, 0);

    const targetCard =
      targetIndex >= 1 && targetIndex <= visibleCards.length
        ? visibleCards[targetIndex - 1]
        : null;
    if (targetCard && (isInitialMount || categoryChanged)) {
      if (isInitialMount && initialCardId) {
        onSelectTemplate(targetCard);
      } else if (activeCategory !== null) {
        onSelectTemplate(targetCard);
      }
    }
  }, [
    activeCategory,
    defaultPalette,
    initialCardId,
    onSelectTemplate,
    palettes,
    scrollToIndex,
    visibleCards,
  ]);

  const handleTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollToIndex(centeredIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollToIndex(centeredIndex + 1);
    }
  };

  const handleSelectCard = useCallback(
    (card: ImageInspirationCard, cardIndex: number) => {
      scrollToIndex(cardIndex, "smooth");
      onSelectTemplate(card);
    },
    [onSelectTemplate, scrollToIndex],
  );

  const handleActionCardClick = useCallback(
    (cardIndex: number) => {
      if (centeredIndex !== cardIndex) {
        scrollToIndex(cardIndex, "smooth");
        onClearTemplateSelection?.();
        return;
      }
      photoInputRef.current?.click();
    },
    [centeredIndex, onClearTemplateSelection, scrollToIndex],
  );

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">Create images</h1>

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

      {/* Minimal Gemini top strip: floating mobile drawer button, toggleable filter tabs, subtle Creations history button */}
      <div className="relative flex w-full shrink-0 items-center justify-center px-12 pb-1 pt-3.5 sm:px-14 sm:pb-1.5 sm:pt-4 md:pl-14">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileSidebar}
          className="absolute left-2.5 top-3 size-9 rounded-full text-gemini-text/80 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10 md:hidden"
        >
          <Menu className="size-5" />
        </Button>

        <div
          role="group"
          className="no-scrollbar flex max-w-full items-center gap-0.5 overflow-x-auto px-2 sm:gap-2 sm:px-0 max-sm:mask-[linear-gradient(90deg,transparent_0,#000_12px,#000_calc(100%-24px),transparent_100%)]"
        >
          {categories.map((tab) => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onCategoryChange(isActive ? null : tab.id)}
                className={cn(
                  "h-9 shrink-0 rounded-full px-2.5 text-[13.5px] font-[370] whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none sm:px-3 sm:text-[15px]",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
                  isActive
                    ? "text-gemini-text"
                    : "text-gemini-text/55 hover:text-gemini-text/90",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onOpenHistory}
                className="absolute right-2.5 top-3 size-9 rounded-full text-gemini-text/70 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10 sm:right-4"
              >
                <History className="size-4.5" />
              </Button>
            }
          />
          <TooltipContent side="bottom">Recent creations</TooltipContent>
        </Tooltip>
      </div>

      {/* Center Carousel Stage — crisp flanking cards, symmetrical edge mask, mid-deck focus */}
      <div className="image-carousel-stage group/carousel relative flex min-h-0 flex-1 items-center">
        <div
          ref={trackRef}
          role="radiogroup"
          onKeyDown={handleTrackKeyDown}
          className="image-carousel-track no-scrollbar"
        >
          <div ref={contentRef} className="image-carousel-content">
            <ImageActionCard
              cardIndex={0}
              isCentered={centeredIndex === 0}
              shaderActive={centeredIndex === 0 && selectedTemplateId === null}
              icon={<ImagePlus className="size-5.5" />}
              title="Start with an idea or photo"
              subtitle={
                hasUploadedAttachment
                  ? "Photo attached — describe your edit below"
                  : "Create with FLUX.1 schnell"
              }
              ariaLabel="Start with an idea or upload a photo"
              highlightRing={hasUploadedAttachment}
              onClick={() => handleActionCardClick(0)}
              onAttachFiles={onAttachFiles}
            />

            {visibleCards.map((card, idx) => {
              const cardIndex = idx + 1;
              return (
                <ImageTemplateCard
                  key={`${activeCategory ?? "all"}-${card.id}`}
                  card={card}
                  cardIndex={cardIndex}
                  isSelected={selectedTemplateId === card.id}
                  isCentered={centeredIndex === cardIndex}
                  priority={Math.abs(cardIndex - centeredIndex) <= 1}
                  onSelect={handleSelectCard}
                />
              );
            })}

            <ImageActionCard
              cardIndex={endCardIndex}
              isCentered={centeredIndex === endCardIndex}
              shaderActive={centeredIndex === endCardIndex}
              icon={<Sparkles className="size-5.5" />}
              title="Create your own style"
              subtitle="Describe your style or drop in a reference photo"
              ariaLabel="Create your own style or upload a reference photo"
              onClick={() => handleActionCardClick(endCardIndex)}
              onAttachFiles={onAttachFiles}
            />
          </div>
        </div>

        {/* Desktop Carousel Navigation Arrows */}
        {canScrollPrev ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => scrollToIndex(centeredIndex - 1)}
            className="absolute left-3 z-20 hidden size-9 rounded-full bg-gemini-surface-elevated/85 text-gemini-text opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 hover:bg-gemini-surface-hover focus-visible:opacity-100 group-hover/carousel:opacity-100 motion-reduce:transition-none md:left-15 lg:inline-flex"
          >
            <ChevronLeft className="size-4.5" />
          </Button>
        ) : null}
        {canScrollNext ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => scrollToIndex(centeredIndex + 1)}
            className="absolute right-3 z-20 hidden size-9 rounded-full bg-gemini-surface-elevated/85 text-gemini-text opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 hover:bg-gemini-surface-hover focus-visible:opacity-100 group-hover/carousel:opacity-100 motion-reduce:transition-none lg:inline-flex"
          >
            <ChevronRight className="size-4.5" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
