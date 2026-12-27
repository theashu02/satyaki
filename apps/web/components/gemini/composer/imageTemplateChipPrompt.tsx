"use client";

import { memo } from "react";
import Image from "next/image";
import { ChevronDown, ImagePlus, Pencil, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import type { GeminiAttachment } from "@/common";
import type { ImageInspirationCard } from "@/components/images/imageTemplates";
import { shouldBypassNextImageOptimization } from "@/components/images/imageUtils";
import { IMAGE_TEMPLATE_PROMPT_STYLES as s } from "@/css/composer.styles";

interface ImageTemplateChipPromptProps {
  selectedTemplate: ImageInspirationCard;
  templateOptions: readonly ImageInspirationCard[];
  attachments: readonly GeminiAttachment[];
  menuPlacement: "up" | "down";
  onTriggerUpload: () => void;
  onRemoveAttachment: (attachmentId: string) => void;
  onSelectTemplate: (card: ImageInspirationCard) => void;
  onSwitchToFreeform: () => void;
}

export const ImageTemplateChipPrompt = memo(function ImageTemplateChipPrompt({
  selectedTemplate,
  templateOptions,
  attachments,
  menuPlacement,
  onTriggerUpload,
  onRemoveAttachment,
  onSelectTemplate,
  onSwitchToFreeform,
}: ImageTemplateChipPromptProps) {
  const firstImage = attachments.find(
    (att) => att.mimeType.startsWith("image/") && att.previewUrl,
  );

  return (
    <div className={s.root}>
      <span>{selectedTemplate.promptPrefix}</span>

      {firstImage?.previewUrl ? (
        <span className={s.imageChip}>
          <Image
            src={firstImage.previewUrl}
            alt={firstImage.name}
            width={24}
            height={24}
            unoptimized
            className={s.imageThumb}
          />
          <span className={s.imageName}>{firstImage.name}</span>
          <button
            type="button"
            onClick={() => onRemoveAttachment(firstImage.id)}
            aria-label={`Remove ${firstImage.name}`}
            className={s.removeBtn}
          >
            <X className={s.removeIcon} />
          </button>
        </span>
      ) : (
        <button type="button" onClick={onTriggerUpload} className={s.addPhotoBtn}>
          <ImagePlus className={s.addPhotoIcon} />
          <span>add photo</span>
        </button>
      )}

      {selectedTemplate.promptSuffix ? (
        <span>{selectedTemplate.promptSuffix}</span>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button type="button" className={s.handleTrigger}>
              <span>{selectedTemplate.handle}</span>
              <ChevronDown className={s.chevronIcon} />
            </button>
          }
        />
        <DropdownMenuContent
          side={menuPlacement === "up" ? "top" : "bottom"}
          align="start"
          sideOffset={8}
          className={s.menuContent}
        >
          <DropdownMenuRadioGroup
            value={selectedTemplate.id}
            onValueChange={(nextId) => {
              const found = templateOptions.find((item) => item.id === nextId);
              if (found) onSelectTemplate(found);
            }}
          >
            {templateOptions.map((item) => (
              <DropdownMenuRadioItem
                key={item.id}
                value={item.id}
                className={s.menuItem}
              >
                <span className={s.optionThumbWrap}>
                  <Image
                    src={item.imageSrc}
                    alt={item.title}
                    fill
                    unoptimized={shouldBypassNextImageOptimization(item.imageSrc)}
                    sizes="28px"
                    className={s.optionThumb}
                  />
                </span>
                <span className={s.optionHandle}>{item.handle}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        onClick={onSwitchToFreeform}
        aria-label="Edit prompt in text input"
        className={s.editBtn}
      >
        <Pencil className={s.editIcon} />
      </button>
    </div>
  );
});
