"use client";

import { memo, useCallback } from "react";
import dynamic from "next/dynamic";
import type { ImageInspirationCard } from "@/components/images/imageTemplates";
import { removeAttachmentThunk, selectComposerAttachments } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const ImageTemplateChipPrompt = dynamic(
  () =>
    import("./imageTemplateChipPrompt").then(
      (mod) => mod.ImageTemplateChipPrompt,
    ),
  { loading: () => null },
);

export const ComposerTemplatePromptSlot = memo(
  function ComposerTemplatePromptSlot({
    selectedTemplate,
    templateOptions,
    menuPlacement,
    onTriggerUpload,
    onSelectTemplate,
    onSwitchToFreeform,
  }: {
    selectedTemplate: ImageInspirationCard;
    templateOptions: readonly ImageInspirationCard[];
    menuPlacement: "up" | "down";
    onTriggerUpload: () => void;
    onSelectTemplate: (card: ImageInspirationCard) => void;
    onSwitchToFreeform: () => void;
  }) {
    const dispatch = useAppDispatch();
    const attachments = useAppSelector(selectComposerAttachments);

    const handleRemoveAttachment = useCallback(
      (attachmentId: string) => {
        dispatch(removeAttachmentThunk(attachmentId));
      },
      [dispatch],
    );

    return (
      <ImageTemplateChipPrompt
        selectedTemplate={selectedTemplate}
        templateOptions={templateOptions}
        attachments={attachments}
        menuPlacement={menuPlacement}
        onTriggerUpload={onTriggerUpload}
        onRemoveAttachment={handleRemoveAttachment}
        onSelectTemplate={onSelectTemplate}
        onSwitchToFreeform={onSwitchToFreeform}
      />
    );
  },
);
