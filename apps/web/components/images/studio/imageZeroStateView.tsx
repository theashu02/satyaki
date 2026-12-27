"use client";

import { ChevronLeft, ChevronRight, History, ImagePlus, Menu, Sparkles } from "lucide-react";
import {
  DEFAULT_IMAGE_MESH_PALETTE,
  IMAGE_TEMPLATE_CATEGORIES,
  type ImageInspirationCard,
  type ImageMeshPalette,
  type ImageTemplateCategory,
  type ImageTemplateCategoryTab,
} from "@satyaki/types/image-templates";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { IMAGE_ZERO_STATE_VIEW_STYLES } from "@/css/images.styles";
import { useImageCarouselController } from "@/hooks/imageHooks/useImageCarouselController";
import { ImageActionCard } from "./imageActionCard";
import { ImageTemplateCard } from "./imageTemplateCard";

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
  const {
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
  } = useImageCarouselController({
    defaultPalette,
    activeCategory,
    visibleCards,
    initialCardId,
    onSelectTemplate,
    onClearTemplateSelection,
    onScrollBlend,
  });

  return (
    <div className={IMAGE_ZERO_STATE_VIEW_STYLES.root}>
      <h1 className={IMAGE_ZERO_STATE_VIEW_STYLES.srOnly}>Create images</h1>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className={IMAGE_ZERO_STATE_VIEW_STYLES.hiddenInput}
        onChange={(event) => {
          if (event.target.files?.length) onAttachFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <div className={IMAGE_ZERO_STATE_VIEW_STYLES.topBar}>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileSidebar}
          className={IMAGE_ZERO_STATE_VIEW_STYLES.menuBtn}
        >
          <Menu className={IMAGE_ZERO_STATE_VIEW_STYLES.menuIcon} />
        </Button>

        <div role="group" className={IMAGE_ZERO_STATE_VIEW_STYLES.tabsGroup}>
          {categories.map((tab) => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onCategoryChange(isActive ? null : tab.id)}
                className={cn(
                  IMAGE_ZERO_STATE_VIEW_STYLES.tabBtn,
                  isActive
                    ? IMAGE_ZERO_STATE_VIEW_STYLES.tabActive
                    : IMAGE_ZERO_STATE_VIEW_STYLES.tabIdle,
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
                className={IMAGE_ZERO_STATE_VIEW_STYLES.historyBtn}
              >
                <History className={IMAGE_ZERO_STATE_VIEW_STYLES.historyIcon} />
              </Button>
            }
          />
          <TooltipContent side="bottom">Recent creations</TooltipContent>
        </Tooltip>
      </div>

      <div className={IMAGE_ZERO_STATE_VIEW_STYLES.stage}>
        <div
          ref={trackRef}
          role="radiogroup"
          onKeyDown={handleTrackKeyDown}
          className={IMAGE_ZERO_STATE_VIEW_STYLES.track}
        >
          <div ref={contentRef} className={IMAGE_ZERO_STATE_VIEW_STYLES.content}>
            <ImageActionCard
              cardIndex={0}
              isCentered={centeredIndex === 0}
              shaderActive={centeredIndex === 0 && selectedTemplateId === null}
              icon={<ImagePlus className={IMAGE_ZERO_STATE_VIEW_STYLES.actionIcon} />}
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
              icon={<Sparkles className={IMAGE_ZERO_STATE_VIEW_STYLES.actionIcon} />}
              title="Create your own style"
              subtitle="Describe your style or drop in a reference photo"
              ariaLabel="Create your own style or upload a reference photo"
              onClick={() => handleActionCardClick(endCardIndex)}
              onAttachFiles={onAttachFiles}
            />
          </div>
        </div>

        {canScrollPrev ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => scrollToIndex(centeredIndex - 1)}
            className={cn(
              IMAGE_ZERO_STATE_VIEW_STYLES.navArrowBase,
              IMAGE_ZERO_STATE_VIEW_STYLES.navArrowPrev,
            )}
          >
            <ChevronLeft className={IMAGE_ZERO_STATE_VIEW_STYLES.navArrowIcon} />
          </Button>
        ) : null}
        {canScrollNext ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => scrollToIndex(centeredIndex + 1)}
            className={cn(
              IMAGE_ZERO_STATE_VIEW_STYLES.navArrowBase,
              IMAGE_ZERO_STATE_VIEW_STYLES.navArrowNext,
            )}
          >
            <ChevronRight className={IMAGE_ZERO_STATE_VIEW_STYLES.navArrowIcon} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
