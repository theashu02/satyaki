"use client";

import { useCallback, useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import type {
  ImageInspirationCard,
  ImageMeshPalette,
  ImageTemplateCategory,
} from "@satyaki/types/image-templates";
import { useCarouselMomentum, type CarouselScrollProgress } from "@/hooks";

interface UseImageCarouselControllerParams {
  defaultPalette: ImageMeshPalette;
  activeCategory: ImageTemplateCategory | null;
  visibleCards: readonly ImageInspirationCard[];
  initialCardId: string | null;
  onSelectTemplate: (card: ImageInspirationCard) => void;
  onClearTemplateSelection?: () => void;
  onScrollBlend?: (
    leftPalette: ImageMeshPalette,
    rightPalette: ImageMeshPalette,
    weight: number,
  ) => void;
}

export function useImageCarouselController({
  defaultPalette,
  activeCategory,
  visibleCards,
  initialCardId,
  onSelectTemplate,
  onClearTemplateSelection,
  onScrollBlend,
}: UseImageCarouselControllerParams) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const initialAlignedRef = useRef(false);
  const prevCategoryRef = useRef<ImageTemplateCategory | null | undefined>(undefined);

  // [Start card (0), ...visibleCards (1..N), End "Create your own style" card (N+1)]
  const totalItems = visibleCards.length + 2;
  const endCardIndex = totalItems - 1;

  const palettes = useMemo<ImageMeshPalette[]>(
    () => [defaultPalette, ...visibleCards.map((card) => card.meshPalette), defaultPalette],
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
      const fallback = defaultPaletteRef.current;
      const leftPalette = list[leftIndex] ?? fallback;
      const rightPalette = list[rightIndex] ?? leftPalette;
      onScrollBlendRef.current?.(leftPalette, rightPalette, weight);
    },
    [],
  );

  const { trackRef, contentRef, centeredIndex, scrollToIndex, canScrollPrev, canScrollNext } =
    useCarouselMomentum({ itemCount: totalItems, onScrollProgress: handleScrollProgress });

  useEffect(() => {
    const isInitialMount = !initialAlignedRef.current;
    const categoryChanged = prevCategoryRef.current !== activeCategory;
    if (!isInitialMount && !categoryChanged) return;

    initialAlignedRef.current = true;
    prevCategoryRef.current = activeCategory;

    let targetIndex = 0;
    if (isInitialMount && initialCardId) {
      const deepLinkIdx = visibleCards.findIndex((card) => card.id === initialCardId);
      if (deepLinkIdx !== -1) targetIndex = deepLinkIdx + 1;
    } else if (activeCategory === null && visibleCards.length > 2) {
      targetIndex = Math.floor(visibleCards.length / 2) + 1;
    } else if (visibleCards.length > 0) {
      targetIndex = 1;
    }

    scrollToIndex(targetIndex, "instant");
    const targetPalette = palettes[targetIndex] ?? defaultPalette;
    onScrollBlendRef.current?.(targetPalette, targetPalette, 0);

    const targetCard =
      targetIndex >= 1 && targetIndex <= visibleCards.length ? visibleCards[targetIndex - 1] : null;
    if (targetCard && ((isInitialMount && initialCardId) || activeCategory !== null)) {
      onSelectTemplate(targetCard);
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

  const handleTrackKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        scrollToIndex(centeredIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        scrollToIndex(centeredIndex + 1);
      }
    },
    [centeredIndex, scrollToIndex],
  );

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

  return {
    photoInputRef,
    trackRef,
    contentRef,
    centeredIndex,
    endCardIndex,
    scrollToIndex,
    canScrollPrev,
    canScrollNext,
    handleTrackKeyDown,
    handleSelectCard,
    handleActionCardClick,
  };
}
