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
} from "@/components/images/imageTemplates";
import {
  ImageMeshBackdrop,
  type ImageMeshBackdropHandle,
} from "@/components/images/imageMeshBackdrop";
import { ImageZeroStateView } from "@/components/images/imageZeroStateView";

const ImageHistoryDrawer = dynamic(
  () =>
    import("@/components/images/imageHistoryDrawer").then(
      (mod) => mod.ImageHistoryDrawer,
    ),
  { ssr: false, loading: () => null },
);
import { PromptComposer } from "@/components/gemini/composer/promptComposer";
import { useImageTemplatesQuery } from "@/hooks/queries";
import {
  addAttachmentsThunk,
  setDraft,
  setMobileSidebarOpen,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

export function ImageHomeWelcome({
  initialTemplates,
}: {
  initialTemplates: ImageTemplatesResponse;
}) {
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const initialCardId = searchParams.get("template");
  const hasUploadedAttachment = useAppSelector(
    (state) => state.composer.attachments.length > 0,
  );

  const { data: queriedCatalog } = useImageTemplatesQuery({
    initialData: initialTemplates,
  });

  const templatesCatalog = queriedCatalog ?? initialTemplates;
  const allCards = templatesCatalog.items;
  const categories = templatesCatalog.categories;
  const defaultPalette =
    templatesCatalog.defaultPalette ?? DEFAULT_IMAGE_MESH_PALETTE;

  const [activeCategory, setActiveCategory] =
    useState<ImageTemplateCategory | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    () =>
      initialCardId && allCards.some((card) => card.id === initialCardId)
        ? initialCardId
        : null,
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
      selectedTemplateId
        ? (allCards.find((card) => card.id === selectedTemplateId) ?? null)
        : null,
    [allCards, selectedTemplateId],
  );

  const handleSelectImageTemplate = useCallback(
    (card: ImageInspirationCard) => {
      setSelectedTemplateId(card.id);
      dispatch(
        setDraft(hasUploadedAttachment ? card.restylePrompt : card.prompt),
      );
      setComposerFocusTick((tick) => tick + 1);
    },
    [dispatch, hasUploadedAttachment],
  );

  const handleClearImageTemplate = useCallback(() => {
    setSelectedTemplateId(null);
  }, []);

  const handleAttachFiles = useCallback(
    (files: FileList | File[]) => {
      dispatch(addAttachmentsThunk(files));
    },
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

  const handleOpenMobileSidebar = useCallback(() => {
    dispatch(setMobileSidebarOpen(true));
  }, [dispatch]);

  const handleOpenHistory = useCallback(() => {
    setHasOpenedHistory(true);
    setHistoryOpen(true);
  }, []);

  const handleCarouselScrollBlend = useCallback(
    (
      leftPalette: ImageMeshPalette,
      rightPalette: ImageMeshPalette,
      weight: number,
    ) => {
      meshBackdropRef.current?.setScrollBlend(
        leftPalette,
        rightPalette,
        weight,
      );
    },
    [],
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-gemini-bg">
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
        className="relative z-10 shrink-0 px-3 pt-2 sm:px-6"
        style={{
          paddingBottom: "calc(20px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="mx-auto max-w-165">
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
