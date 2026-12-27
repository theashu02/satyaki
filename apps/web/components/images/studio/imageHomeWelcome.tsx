"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  DEFAULT_IMAGE_MESH_PALETTE,
  filterImageTemplates,
  type ImageInspirationCard,
  type ImageMeshPalette,
  type ImageTemplateCategory,
  type ImageTemplatesResponse,
} from "@satyaki/types/image-templates";
import { PromptComposer } from "@/components/gemini/composer/promptComposer";
import { IMAGE_HOME_WELCOME_STYLES } from "@/css/images.styles";
import { useImageTemplatesQuery } from "@/hooks/queries";
import { addAttachmentsThunk, setDraft, setMobileSidebarOpen } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ImageMeshBackdrop, type ImageMeshBackdropHandle } from "./imageMeshBackdrop";
import { ImageZeroStateView } from "./imageZeroStateView";

const ImageHistoryDrawer = dynamic(
  () => import("../cards/imageHistoryDrawer").then((mod) => mod.ImageHistoryDrawer),
  { ssr: false, loading: () => null },
);

export function ImageHomeWelcome({
  initialTemplates,
}: {
  initialTemplates: ImageTemplatesResponse;
}) {
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const initialCardId = searchParams.get("template");
  const hasUploadedAttachment = useAppSelector((state) => state.composer.attachments.length > 0);

  const { data: queriedCatalog } = useImageTemplatesQuery({ initialData: initialTemplates });
  const templatesCatalog = queriedCatalog ?? initialTemplates;
  const allCards = templatesCatalog.items;
  const categories = templatesCatalog.categories;
  const defaultPalette = templatesCatalog.defaultPalette ?? DEFAULT_IMAGE_MESH_PALETTE;

  const [activeCategory, setActiveCategory] = useState<ImageTemplateCategory | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(() =>
    initialCardId && allCards.some((card) => card.id === initialCardId) ? initialCardId : null,
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hasOpenedHistory, setHasOpenedHistory] = useState(false);
  const [composerFocusTick, setComposerFocusTick] = useState(0);
  const meshBackdropRef = useRef<ImageMeshBackdropHandle>(null);

  const visibleCards = useMemo(
    () => filterImageTemplates(allCards, activeCategory),
    [allCards, activeCategory],
  );

  const selectedTemplate = useMemo(
    () =>
      selectedTemplateId ? (allCards.find((card) => card.id === selectedTemplateId) ?? null) : null,
    [allCards, selectedTemplateId],
  );

  const handleSelectImageTemplate = useCallback(
    (card: ImageInspirationCard) => {
      setSelectedTemplateId(card.id);
      dispatch(setDraft(hasUploadedAttachment ? card.restylePrompt : card.prompt));
      setComposerFocusTick((tick) => tick + 1);
    },
    [dispatch, hasUploadedAttachment],
  );

  const handleClearImageTemplate = useCallback(() => setSelectedTemplateId(null), []);
  const handleAttachFiles = useCallback(
    (files: FileList | File[]) => dispatch(addAttachmentsThunk(files)),
    [dispatch],
  );
  const handleReusePrompt = useCallback(
    (prompt: string) => {
      setSelectedTemplateId(null);
      dispatch(setDraft(prompt));
      setComposerFocusTick((tick) => tick + 1);
    },
    [dispatch],
  );
  const handleOpenMobileSidebar = useCallback(
    () => dispatch(setMobileSidebarOpen(true)),
    [dispatch],
  );
  const handleOpenHistory = useCallback(() => {
    setHasOpenedHistory(true);
    setHistoryOpen(true);
  }, []);
  const handleCarouselScrollBlend = useCallback(
    (leftPalette: ImageMeshPalette, rightPalette: ImageMeshPalette, weight: number) => {
      meshBackdropRef.current?.setScrollBlend(leftPalette, rightPalette, weight);
    },
    [],
  );

  return (
    <div className={IMAGE_HOME_WELCOME_STYLES.root}>
      <ImageMeshBackdrop ref={meshBackdropRef} />

      <ImageZeroStateView
        categories={categories}
        defaultPalette={defaultPalette}
        activeCategory={activeCategory}
        visibleCards={visibleCards}
        initialCardId={initialCardId}
        selectedTemplateId={selectedTemplateId}
        hasUploadedAttachment={hasUploadedAttachment}
        onCategoryChange={setActiveCategory}
        onAttachFiles={handleAttachFiles}
        onSelectTemplate={handleSelectImageTemplate}
        onClearTemplateSelection={handleClearImageTemplate}
        onOpenMobileSidebar={handleOpenMobileSidebar}
        onOpenHistory={handleOpenHistory}
        onScrollBlend={handleCarouselScrollBlend}
      />

      <div
        className={IMAGE_HOME_WELCOME_STYLES.composerWrap}
        style={{ paddingBottom: "calc(20px + env(safe-area-inset-bottom, 0px))" }}
      >
        <div className={IMAGE_HOME_WELCOME_STYLES.composerInner}>
          <PromptComposer
            menuPlacement="up"
            autoFocus
            focusTrigger={composerFocusTick}
            imageMode
            selectedTemplate={selectedTemplate}
            templateOptions={visibleCards}
            onSelectTemplate={handleSelectImageTemplate}
            onClearTemplate={handleClearImageTemplate}
          />
        </div>
      </div>

      {hasOpenedHistory ? (
        <ImageHistoryDrawer
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          onReusePrompt={handleReusePrompt}
        />
      ) : null}
    </div>
  );
}
