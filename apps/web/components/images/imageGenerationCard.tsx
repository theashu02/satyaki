"use client";

import { memo } from "react";
import dynamic from "next/dynamic";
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
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button, buttonVariants } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import type { ImageAspectRatio } from "@satyaki/types";
import type { GeminiGeneratedImage } from "@/common";
import { useGeneratedImageActions } from "@/hooks";
import { TooltipIconButton } from "@/components/gemini/shared/tooltipIconButton";
import {
  getAspectRatioClass,
  OVERLAY_CONTROL_CLASS,
  shouldBypassNextImageOptimization,
} from "./imageUtils";
import { LumaVeilLoader } from "./shaders/lumaVeil";

const ImagePreviewDialog = dynamic(
  () => import("./imagePreviewDialog").then((mod) => mod.ImagePreviewDialog),
  { ssr: false, loading: () => null },
);

interface ImageGenerationCardProps {
  item: GeminiGeneratedImage;
  aspectRatio?: ImageAspectRatio;
  errorTitle?: string;
  onRetry: () => void;
  onEdit?: () => void;
}

export const ImageGenerationCard = memo(function ImageGenerationCard({
  item,
  aspectRatio,
  errorTitle = "Image generation failed",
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

  const isLoadingStage =
    item.stage === "refining" ||
    item.stage === "generating" ||
    item.stage === "uploading";
  const isComplete = item.stage === "complete" && item.imageUrl !== null;
  const showErrorSurface =
    item.stage === "error" || (isComplete && isImageFailed);

  const loadingStageLabel =
    item.stage === "refining"
      ? "Refining prompt…"
      : item.stage === "uploading"
        ? "Saving image…"
        : "Generating image…";

  return (
    <div className="w-full max-w-md space-y-2">
      {item.sourceAttachmentName || item.parentImageId ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className="h-6 border-gemini-border/75 bg-gemini-surface/75 px-2.5 text-[11px] font-normal text-gemini-text-muted"
          >
            {item.sourceAttachmentName
              ? `Edited from upload: ${item.sourceAttachmentName}`
              : "Edited from previous result"}
          </Badge>
        </div>
      ) : null}

      <div
        className={cn(
          "group relative w-full overflow-hidden rounded-3xl",
          getAspectRatioClass(aspectRatio),
          showErrorSurface ? "bg-gemini-surface" : "bg-transparent",
        )}
      >
        {item.stage === "error" ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="flex size-11 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <AlertCircle className="size-5" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium text-gemini-text">
                {errorTitle}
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
              <>
                <LumaVeilLoader
                  phase={isLoadingStage ? "loading" : "revealing"}
                />
                {isLoadingStage ? (
                  <span
                    className="pointer-events-none absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[11.5px] font-medium text-white/90 backdrop-blur-md"
                  >
                    <Loader2 className="size-3 animate-spin" />
                    <span>{loadingStageLabel}</span>
                  </span>
                ) : null}
              </>
            )}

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
                      unoptimized={shouldBypassNextImageOptimization(
                        item.imageUrl,
                      )}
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
            <div className="mt-1 space-y-1 text-xs leading-relaxed text-gemini-text-muted">
              <p>{item.refinedPrompt}</p>
              <p className="text-[11px] text-gemini-text-subtle">
                {[
                  item.aspectRatio ? item.aspectRatio : null,
                  typeof item.steps === "number" ? `${item.steps} steps` : null,
                  "FLUX.1 schnell",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {isComplete && item.imageUrl && previewOpen ? (
        <ImagePreviewDialog
          open={previewOpen}
          onOpenChange={setPreviewOpen}
          imageUrl={item.imageUrl}
          prompt={item.originalPrompt}
          aspectRatio={aspectRatio}
          isDownloading={isDownloading}
          onDownload={() => void downloadImage()}
        />
      ) : null}
    </div>
  );
});
