"use client";

import { useCallback, useRef, useState } from "react";
import type {
  ImageInspirationCard,
  ImageMeshPalette,
} from "@/components/images/imageTemplates";
import { ImageMeshBackdrop, type ImageMeshBackdropHandle } from "@/components/images/imageMeshBackdrop";
import { ImageZeroStateView } from "@/components/images/imageZeroStateView";
import { PromptComposer } from "@/components/gemini/composer/promptComposer";
import { setDraft } from "@/store/slices/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { addAttachmentsThunk } from "@/store/thunks";

export function ImageHomeWelcome() {
  const dispatch = useAppDispatch();
  const hasUploadedAttachment = useAppSelector(
    (state) => state.composer.attachments.length > 0,
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  const [composerFocusTick, setComposerFocusTick] = useState(0);
  const meshBackdropRef = useRef<ImageMeshBackdropHandle>(null);

  const handleSelectImageTemplate = useCallback(
    (card: ImageInspirationCard) => {
      setSelectedTemplateId(card.id);
      dispatch(setDraft(hasUploadedAttachment ? card.restylePrompt : card.prompt));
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
        selectedTemplateId={selectedTemplateId}
        hasUploadedAttachment={hasUploadedAttachment}
        onAttachFiles={handleAttachFiles}
        onSelectTemplate={handleSelectImageTemplate}
        onClearTemplateSelection={handleClearImageTemplate}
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
          />
        </div>
      </div>
    </div>
  );
}
