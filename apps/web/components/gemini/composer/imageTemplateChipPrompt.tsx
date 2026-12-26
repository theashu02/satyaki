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
import { cn } from "@repo/ui/utils";
import type { GeminiAttachment } from "@/common";
import type { ImageInspirationCard } from "@/components/images/imageTemplates";
import { shouldBypassNextImageOptimization } from "@/components/images/imageUtils";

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
    <div className="satyaki-composer-text flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-2 py-0.5 text-[16px] leading-8 text-gemini-text sm:text-[17px]">
      <span>{selectedTemplate.promptPrefix}</span>

      {firstImage?.previewUrl ? (
        <span className="inline-flex h-8 max-w-44 items-center gap-1.5 rounded-full bg-black/10 pl-1 pr-2 text-[14px] text-gemini-text dark:bg-white/14">
          <Image
            src={firstImage.previewUrl}
            alt={firstImage.name}
            width={24}
            height={24}
            unoptimized
            className="size-6 shrink-0 rounded-full object-cover"
          />
          <span className="truncate">{firstImage.name}</span>
          <button
            type="button"
            onClick={() => onRemoveAttachment(firstImage.id)}
            aria-label={`Remove ${firstImage.name}`}
            className="shrink-0 rounded-full p-0.5 opacity-75 transition-opacity hover:bg-white/15 hover:opacity-100"
          >
            <X className="size-3" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={onTriggerUpload}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-gemini-text-muted/65 px-2.5 text-[15px] font-normal text-gemini-text transition-colors duration-150",
            "hover:border-gemini-text hover:bg-black/6 dark:hover:bg-white/8",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
          )}
        >
          <ImagePlus className="size-4 shrink-0 opacity-85" />
          <span>add photo</span>
        </button>
      )}

      {selectedTemplate.promptSuffix ? (
        <span>{selectedTemplate.promptSuffix}</span>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              className={cn(
                "inline-flex h-8 items-center gap-1 rounded-full bg-black/8 px-2.5 text-[15px] font-normal text-gemini-text transition-colors duration-150",
                "hover:bg-black/14 dark:bg-white/12 dark:hover:bg-white/18",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
              )}
            >
              <span>{selectedTemplate.handle}</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-75" />
            </button>
          }
        />
        <DropdownMenuContent
          side={menuPlacement === "up" ? "top" : "bottom"}
          align="start"
          sideOffset={8}
          className="no-scrollbar max-h-72 w-60 overflow-y-auto rounded-2xl border border-gemini-border/60 bg-gemini-surface-elevated/92 p-1.5 shadow-2xl backdrop-blur-2xl ring-0"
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
                className="flex items-center gap-2.5 rounded-xl py-1.5 pl-2 pr-9 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
              >
                <span className="relative size-7 shrink-0 overflow-hidden rounded-[8px] bg-gemini-surface">
                  <Image
                    src={item.imageSrc}
                    alt={item.title}
                    fill
                    unoptimized={shouldBypassNextImageOptimization(item.imageSrc)}
                    sizes="28px"
                    className="object-cover"
                  />
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {item.handle}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        onClick={onSwitchToFreeform}
        aria-label="Edit prompt in text input"
        className="inline-flex size-7 items-center justify-center rounded-full text-gemini-text-muted transition-colors duration-150 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10"
      >
        <Pencil className="size-3.5" />
      </button>
    </div>
  );
});
