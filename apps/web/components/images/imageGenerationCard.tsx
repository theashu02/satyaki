"use client";

import { memo } from "react";
import Image from "next/image";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button, buttonVariants } from "@repo/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@repo/ui/dialog";
import { Skeleton } from "@repo/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import type { ImageGenerationStage } from "@satyaki/types";
import { useGeneratedImageActions } from "@/hooks/useGeneratedImageActions";
import { TooltipIconButton } from "@/components/gemini/shared/tooltipIconButton";

const LOADING_STAGE_LABELS: Partial<Record<ImageGenerationStage, string>> = {
  refining: "Refining your prompt...",
  generating: "Generating image...",
  uploading: "Uploading to storage...",
};

const OVERLAY_CONTROL_CLASS =
  "rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 hover:text-white focus-visible:ring-white/80";

export interface ImageCardData {
  id: string;
  originalPrompt: string;
  refinedPrompt: string | null;
  stage: ImageGenerationStage;
  imageUrl: string | null;
  key: string | null;
  error: string | null;
}

interface ImageGenerationCardProps {
  item: ImageCardData;
  onRetry: () => void;
  onEdit?: () => void;
}

export const ImageGenerationCard = memo(function ImageGenerationCard({
  item,
  onRetry,
  onEdit,
}: ImageGenerationCardProps) {
  const {
    previewOpen,
    setPreviewOpen,
    refinedExpanded,
    toggleRefinedExpanded,
    isImageLoaded,
    isImageFailed,
    markLoaded,
    markFailed,
    isDownloading,
    copied,
    shared,
    downloadImage,
    copyImage,
    shareImage,
  } = useGeneratedImageActions({
    id: item.id,
    prompt: item.originalPrompt,
    imageUrl: item.imageUrl,
  });

  const stageLabel = LOADING_STAGE_LABELS[item.stage] ?? null;
  const isLoadingStage = stageLabel !== null;
  const isComplete = item.stage === "complete" && item.imageUrl !== null;

  return (
    <div className="w-full max-w-md space-y-2">
      <div className="group relative aspect-square w-full overflow-hidden rounded-2xl bg-gemini-surface">
        {item.stage === "error" ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="flex size-11 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <AlertCircle className="size-5" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium text-gemini-text">
                Image generation failed
              </p>
              <p className="line-clamp-4 text-xs leading-relaxed text-gemini-text-muted">
                {item.error ??
                  "Something went wrong while generating this image."}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetry}
              className="mt-1 rounded-full px-4 text-xs"
            >
              <RotateCcw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : (
          <>
            {(!isComplete || (!isImageLoaded && !isImageFailed)) && (
              <Skeleton className="h-full w-full rounded-2xl bg-gemini-surface-hover/85" />
            )}

            {isLoadingStage && stageLabel ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                <Badge
                  variant="secondary"
                  className="h-8 gap-2 rounded-full bg-gemini-surface-elevated/90 px-3.5 text-xs font-medium text-gemini-text shadow-sm backdrop-blur-md"
                >
                  <Loader2 className="size-3.5 animate-spin text-gemini-accent" />
                  <span>{stageLabel}</span>
                </Badge>
              </div>
            ) : null}

            {isComplete && item.imageUrl ? (
              isImageFailed ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <AlertCircle className="size-5 text-gemini-text-subtle" />
                  <p className="text-xs text-gemini-text-muted">
                    Unable to preview image inline.
                  </p>
                  <a
                    href={item.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({ variant: "secondary", size: "sm" }),
                      "rounded-full px-4 text-xs",
                    )}
                  >
                    <ExternalLink className="size-3.5" />
                    <span>Open image</span>
                  </a>
                </div>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setPreviewOpen(true)}
                    aria-label="Preview full-sized image"
                    className="relative block h-full w-full cursor-zoom-in rounded-none p-0 hover:bg-transparent active:translate-y-0"
                  >
                    <Image
                      src={item.imageUrl}
                      alt={item.originalPrompt}
                      fill
                      sizes="(max-width: 640px) 100vw, 448px"
                      onLoad={markLoaded}
                      onError={markFailed}
                      className={cn(
                        "object-cover transition-opacity duration-300",
                        isImageLoaded ? "opacity-100" : "opacity-0",
                      )}
                    />
                  </Button>

                  {isImageLoaded ? (
                    <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5 opacity-95 transition-opacity duration-150 sm:opacity-85 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      {onEdit ? (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={onEdit}
                                aria-label="Edit image prompt"
                                className={cn(
                                  OVERLAY_CONTROL_CLASS,
                                  "h-8 px-3 text-xs",
                                )}
                              >
                                Edit
                              </Button>
                            }
                          />
                          <TooltipContent side="bottom">
                            Edit prompt
                          </TooltipContent>
                        </Tooltip>
                      ) : null}

                      <TooltipIconButton
                        tooltip={shared ? "Link ready" : "Share image"}
                        tooltipSide="bottom"
                        size="icon-sm"
                        onClick={() => void shareImage()}
                        aria-label="Share image"
                        className={OVERLAY_CONTROL_CLASS}
                      >
                        {shared ? (
                          <Check className="size-4" />
                        ) : (
                          <Share2 className="size-4" />
                        )}
                      </TooltipIconButton>

                      <TooltipIconButton
                        tooltip={copied ? "Copied" : "Copy image"}
                        tooltipSide="bottom"
                        size="icon-sm"
                        onClick={() => void copyImage()}
                        aria-label="Copy image"
                        className={OVERLAY_CONTROL_CLASS}
                      >
                        {copied ? (
                          <Check className="size-4" />
                        ) : (
                          <Copy className="size-4" />
                        )}
                      </TooltipIconButton>

                      <TooltipIconButton
                        tooltip="Download full size"
                        tooltipSide="bottom"
                        size="icon-sm"
                        disabled={isDownloading}
                        onClick={() => void downloadImage()}
                        aria-label="Download full-sized image"
                        className={OVERLAY_CONTROL_CLASS}
                      >
                        {isDownloading ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Download className="size-4" />
                        )}
                      </TooltipIconButton>
                    </div>
                  ) : null}
                </>
              )
            ) : null}
          </>
        )}
      </div>

      {(item.stage === "generating" || item.stage === "uploading") &&
      item.refinedPrompt ? (
        <p className="text-xs leading-relaxed text-gemini-text-muted">
          <span className="font-medium text-gemini-accent">
            Refined prompt:{" "}
          </span>
          {item.refinedPrompt}
        </p>
      ) : null}

      {isComplete && item.refinedPrompt ? (
        <div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-expanded={refinedExpanded}
            onClick={toggleRefinedExpanded}
            className="h-auto px-0 py-0.5 text-xs font-normal text-gemini-text-subtle hover:bg-transparent hover:text-gemini-text"
          >
            <Sparkles className="size-3.5 text-gemini-accent" />
            <span>Refined prompt</span>
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-150",
                refinedExpanded && "rotate-180",
              )}
            />
          </Button>
          {refinedExpanded ? (
            <p className="mt-1 text-xs leading-relaxed text-gemini-text-muted">
              {item.refinedPrompt}
            </p>
          ) : null}
        </div>
      ) : null}

      {isComplete && item.imageUrl ? (
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent
            showCloseButton={false}
            className="w-auto max-w-[92vw] border-0 bg-transparent p-0 shadow-none ring-0 sm:max-w-xl"
          >
            <DialogTitle className="sr-only">{item.originalPrompt}</DialogTitle>
            <div className="relative aspect-square w-[min(88vw,70dvh)] max-w-xl overflow-hidden rounded-2xl bg-black/90">
              <DialogClose
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Close image preview"
                    className={cn(
                      OVERLAY_CONTROL_CLASS,
                      "absolute right-3 top-3 z-10",
                    )}
                  />
                }
              >
                <X className="size-4" />
                <span className="sr-only">Close</span>
              </DialogClose>
              <Image
                src={item.imageUrl}
                alt={item.originalPrompt}
                fill
                sizes="(max-width: 640px) 88vw, 576px"
                className="object-contain"
              />
              <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
                <a
                  href={item.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    OVERLAY_CONTROL_CLASS,
                    "h-8 px-3 text-xs",
                  )}
                >
                  <ExternalLink className="size-3.5" />
                  <span>Open</span>
                </a>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isDownloading}
                  onClick={() => void downloadImage()}
                  aria-label="Download full-sized image"
                  className={cn(OVERLAY_CONTROL_CLASS, "h-8 px-3 text-xs")}
                >
                  <Download className="size-3.5" />
                  <span>Download</span>
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
});
