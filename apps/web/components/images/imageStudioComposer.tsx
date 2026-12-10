"use client";

import {
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUp,
  ChevronDown,
  Image as ImageIcon,
  Layers,
  Mic,
  Plus,
  Ratio,
  Sparkles,
  Square,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import type { ImageAspectRatio } from "@satyaki/types";
import type {
  AttachedImageAsset,
  ImageStudioTurn,
} from "@/hooks/imageStudioState";
import { useAutoResizeTextarea } from "@/hooks/useAutoResizeTextarea";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { useTransientMessage } from "@/hooks/useTransientState";
import { TooltipIconButton } from "@/components/gemini/shared/tooltipIconButton";
import { IMAGE_ASPECT_RATIOS } from "./imageUtils";

interface ImageStudioComposerProps {
  draft: string;
  aspectRatio: ImageAspectRatio;
  attachedImage: AttachedImageAsset | null;
  activeStyleHandle: string | null;
  activeEditTarget: ImageStudioTurn | null;
  isBusy: boolean;
  validationError: string | null;
  textareaFocusRef?: RefObject<HTMLTextAreaElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onDraftChange: (next: string) => void;
  onAspectRatioChange: (ratio: ImageAspectRatio) => void;
  onAttachFile: (file: File) => void;
  onRemoveAttachment: () => void;
  onClearStyle: () => void;
  onClearEditTarget: () => void;
  onResetStudio: () => void;
  onSubmit: () => void;
  onStop: () => void;
}

export function ImageStudioComposer({
  draft,
  aspectRatio,
  attachedImage,
  activeStyleHandle,
  activeEditTarget,
  isBusy,
  validationError,
  textareaFocusRef,
  fileInputRef,
  onDraftChange,
  onAspectRatioChange,
  onAttachFile,
  onRemoveAttachment,
  onClearStyle,
  onClearEditTarget,
  onResetStudio,
  onSubmit,
  onStop,
}: ImageStudioComposerProps) {
  const [isDragging, setIsDragging] = useState(false);
  const { message: notice, show: showNotice } = useTransientMessage(2600);
  const { textareaRef } = useAutoResizeTextarea(draft);
  const internalRatioTriggerRef = useRef<HTMLButtonElement>(null);

  const setMergedTextareaRef = (el: HTMLTextAreaElement | null) => {
    textareaRef.current = el;
    if (textareaFocusRef) {
      textareaFocusRef.current = el;
    }
  };

  const { isListening, toggleDictation } = useSpeechDictation({
    currentValue: draft,
    onTranscript: onDraftChange,
    onUnsupported: showNotice,
  });

  const canSend = draft.trim().length > 0 && !isBusy;

  const placeholderText = attachedImage
    ? "Describe how to edit this photo..."
    : activeEditTarget
      ? 'Describe your next edit (e.g. "make the background blue")...'
      : "Describe your image";

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const file = event.clipboardData?.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onAttachFile(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onAttachFile(file);
    }
  };

  const hasContextChips = Boolean(
    attachedImage || activeStyleHandle || (!attachedImage && activeEditTarget),
  );

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "relative w-full rounded-[32px] border border-gemini-composer-border/75 bg-gemini-composer/90 px-3 pb-2.5 pt-3 shadow-gemini-composer backdrop-blur-2xl transition-[border-color,box-shadow] duration-150 focus-within:border-gemini-outline",
        isDragging && "border-gemini-accent ring-2 ring-gemini-accent/25",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label="Attach reference image"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            onAttachFile(file);
          }
          event.target.value = "";
        }}
      />

      <div className="flex flex-col gap-1.5">
        {hasContextChips ? (
          <div className="flex w-full flex-wrap items-center gap-2 px-2 pb-1">
            {attachedImage ? (
              <Badge
                variant="outline"
                className="h-7 max-w-56 gap-2 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text"
              >
                <Image
                  src={attachedImage.previewUrl}
                  alt={attachedImage.name}
                  width={18}
                  height={18}
                  unoptimized
                  className="size-4.5 rounded object-cover"
                />
                <span className="truncate">{attachedImage.name}</span>
                <button
                  type="button"
                  onClick={onRemoveAttachment}
                  aria-label={`Remove ${attachedImage.name}`}
                  className="rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : activeEditTarget?.imageUrl ? (
              <Badge className="h-7 gap-2 bg-gemini-surface-active px-2.5 text-xs font-medium text-gemini-surface-active-fg">
                <Image
                  src={activeEditTarget.imageUrl}
                  alt={activeEditTarget.request.prompt}
                  width={18}
                  height={18}
                  unoptimized
                  className="size-4.5 rounded object-cover"
                />
                <span className="max-w-44 truncate">
                  Editing latest image
                </span>
                <button
                  type="button"
                  onClick={onClearEditTarget}
                  title="Start a brand new image instead"
                  aria-label="Start a fresh image instead of editing the latest result"
                  className="rounded-full p-0.5 hover:bg-foreground/10"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}

            {activeStyleHandle ? (
              <Badge
                variant="secondary"
                className="h-7 gap-1.5 bg-gemini-surface px-3 text-xs font-medium text-gemini-text"
              >
                <Sparkles className="size-3.5 text-gemini-accent" />
                <span>{activeStyleHandle}</span>
                <button
                  type="button"
                  onClick={onClearStyle}
                  aria-label={`Remove style ${activeStyleHandle}`}
                  className="rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
          </div>
        ) : null}

        <div className="w-full px-2">
          <textarea
            ref={setMergedTextareaRef}
            rows={1}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholderText}
            aria-label="Describe your image"
            className="gemini-scrollbar block max-h-44 min-h-8 w-full resize-none border-0 bg-transparent py-1 text-[15px] leading-6 text-gemini-text placeholder:text-gemini-text-subtle focus:outline-none sm:text-[15.5px]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Upload image or studio options"
                    className="size-9 shrink-0 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
                  >
                    <Plus className="size-5" />
                  </Button>
                }
              />
              <DropdownMenuContent
                side="top"
                align="start"
                sideOffset={8}
                className="w-60 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
              >
                <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
                  Image Studio
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
                >
                  <Upload className="size-4 text-gemini-text-muted" />
                  <span>Upload reference photo</span>
                </DropdownMenuItem>
                {activeEditTarget ? (
                  <DropdownMenuItem
                    onClick={onClearEditTarget}
                    className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
                  >
                    <Layers className="size-4 text-gemini-text-muted" />
                    <span>New unrelated image</span>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator className="my-1 bg-gemini-border" />
                <DropdownMenuItem
                  onClick={onResetStudio}
                  className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
                >
                  <Sparkles className="size-4 text-gemini-text-muted" />
                  <span>Reset studio</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Link
              href="/"
              aria-label="Deselect Images and return to Gemini chat"
              title="Back to chat mode"
              className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-gemini-surface-active/80 px-3 text-xs font-medium text-gemini-surface-active-fg transition-colors hover:bg-gemini-surface-active"
            >
              <ImageIcon className="size-3.5" />
              <span>Images</span>
              <X className="size-3 opacity-80" />
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    ref={internalRatioTriggerRef}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Select aspect ratio"
                    className="h-8.5 gap-1.5 rounded-full border border-gemini-border/70 bg-gemini-surface/75 px-3 text-xs font-medium text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
                  >
                    <Ratio className="size-3.5" />
                    <span>{aspectRatio}</span>
                    <ChevronDown className="size-3 opacity-75" />
                  </Button>
                }
              />
              <DropdownMenuContent
                side="top"
                align="start"
                sideOffset={8}
                className="w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
              >
                <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
                  Aspect ratio
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={aspectRatio}
                  onValueChange={(val) =>
                    onAspectRatioChange(val as ImageAspectRatio)
                  }
                >
                  {IMAGE_ASPECT_RATIOS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.id}
                      value={option.id}
                      className="rounded-xl py-2 pl-3 pr-8 text-xs text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
                    >
                      <span>{option.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <TooltipIconButton
              tooltip={isListening ? "Listening..." : "Dictate"}
              tooltipSide="top"
              size="icon"
              onClick={toggleDictation}
              aria-label="Dictate prompt"
              aria-pressed={isListening}
              className={cn(
                "size-9 shrink-0 rounded-full",
                isListening
                  ? "animate-pulse bg-gemini-surface-active text-gemini-accent"
                  : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
              )}
            >
              <Mic className="size-4.5" />
            </TooltipIconButton>

            {isBusy ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onStop}
                aria-label="Stop generating image"
                className="size-9 shrink-0 rounded-full bg-gemini-surface-hover text-gemini-text hover:opacity-90"
              >
                <Square className="size-3.5 fill-current" />
              </Button>
            ) : (
              <Button
                type="button"
                size="icon"
                disabled={!canSend}
                onClick={onSubmit}
                aria-label="Generate or edit image"
                className="size-9 shrink-0 rounded-full bg-gemini-accent text-gemini-accent-fg hover:bg-gemini-accent/90 disabled:opacity-45"
              >
                <ArrowUp className="size-4.5" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {validationError || notice ? (
        <div
          role={validationError ? "alert" : "status"}
          className={cn(
            "mx-2 mt-1.5 rounded-xl px-3 py-1.5 text-xs",
            validationError
              ? "bg-destructive/12 text-destructive"
              : "bg-gemini-surface text-gemini-text-muted",
          )}
        >
          {validationError ?? notice}
        </div>
      ) : null}
    </div>
  );
}
