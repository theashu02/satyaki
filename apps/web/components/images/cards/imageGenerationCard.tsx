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
import type { ImageAspectRatio } from "@satyaki/types";
import { Badge } from "@repo/ui/badge";
import { Button, buttonVariants } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import type { GeminiGeneratedImage } from "@/common";
import { getAspectRatioClass, shouldBypassNextImageOptimization } from "@/common/utils/imageUtils";
import { TooltipIconButton } from "@/components/gemini/shared/tooltipIconButton";
import { IMAGE_GENERATION_CARD_STYLES, IMAGE_SHARED_STYLES } from "@/css/images.styles";
import { useGeneratedImageActions } from "@/hooks";
import { LumaVeilLoader } from "../shaders/lumaVeil";

const ImagePreviewDialog = dynamic(
  () => import("./imagePreviewDialog").then((mod) => mod.ImagePreviewDialog),
  { ssr: false, loading: () => null },
);

const LOADING_STAGE_LABELS: Record<string, string> = {
  refining: "Refining prompt…",
  uploading: "Saving image…",
};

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
    item.stage === "refining" || item.stage === "generating" || item.stage === "uploading";
  const isComplete = item.stage === "complete" && item.imageUrl !== null;
  const showErrorSurface = item.stage === "error" || (isComplete && isImageFailed);
  const loadingStageLabel = LOADING_STAGE_LABELS[item.stage] ?? "Generating image…";
  const ShareIcon = shared ? Check : Share2;
  const CopyIcon = copied ? Check : Copy;
  const DownloadIcon = isDownloading ? Loader2 : Download;

  const metaLine = [
    item.aspectRatio || null,
    typeof item.steps === "number" ? `${item.steps} steps` : null,
    "FLUX.1 schnell",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={IMAGE_GENERATION_CARD_STYLES.root}>
      {item.sourceAttachmentName || item.parentImageId ? (
        <div className={IMAGE_GENERATION_CARD_STYLES.originRow}>
          <Badge variant="outline" className={IMAGE_GENERATION_CARD_STYLES.originBadge}>
            {item.sourceAttachmentName
              ? `Edited from upload: ${item.sourceAttachmentName}`
              : "Edited from previous result"}
          </Badge>
        </div>
      ) : null}

      <div
        className={cn(
          IMAGE_GENERATION_CARD_STYLES.frame,
          getAspectRatioClass(aspectRatio),
          showErrorSurface
            ? IMAGE_GENERATION_CARD_STYLES.frameError
            : IMAGE_GENERATION_CARD_STYLES.frameTransparent,
        )}
      >
        {item.stage === "error" ? (
          <div className={IMAGE_GENERATION_CARD_STYLES.stateWrap}>
            <span className={IMAGE_GENERATION_CARD_STYLES.errorIconWrap}>
              <AlertCircle className={IMAGE_GENERATION_CARD_STYLES.errorIcon} />
            </span>
            <div className={IMAGE_GENERATION_CARD_STYLES.errorTextWrap}>
              <p className={IMAGE_GENERATION_CARD_STYLES.errorTitle}>{errorTitle}</p>
              <p className={IMAGE_GENERATION_CARD_STYLES.errorDesc}>
                {item.error ?? "Something went wrong while generating this image."}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={onRetry}
              className={IMAGE_GENERATION_CARD_STYLES.stateBtn}
            >
              <RotateCcw className={IMAGE_GENERATION_CARD_STYLES.smallIcon} />
              <span>Retry</span>
            </Button>
          </div>
        ) : (
          <>
            {(!isComplete || (!isImageLoaded && !isImageFailed)) && (
              <>
                <LumaVeilLoader phase={isLoadingStage ? "loading" : "revealing"} />
                {isLoadingStage ? (
                  <span className={IMAGE_GENERATION_CARD_STYLES.stageBadge}>
                    <Loader2 className={IMAGE_GENERATION_CARD_STYLES.stageSpinner} />
                    <span>{loadingStageLabel}</span>
                  </span>
                ) : null}
              </>
            )}

            {isComplete && item.imageUrl ? (
              isImageFailed ? (
                <div className={IMAGE_GENERATION_CARD_STYLES.stateWrap}>
                  <AlertCircle className={IMAGE_GENERATION_CARD_STYLES.failedIcon} />
                  <p className={IMAGE_GENERATION_CARD_STYLES.failedText}>
                    Unable to preview image inline.
                  </p>
                  <a
                    href={item.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({ variant: "secondary", size: "sm" }),
                      IMAGE_GENERATION_CARD_STYLES.smallBtn,
                    )}
                  >
                    <ExternalLink className={IMAGE_GENERATION_CARD_STYLES.smallIcon} />
                    <span>Open image</span>
                  </a>
                </div>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    onClick={() => setPreviewOpen(true)}
                    aria-label="Preview full-sized image"
                    className={IMAGE_GENERATION_CARD_STYLES.previewBtn}
                  >
                    <Image
                      src={item.imageUrl}
                      alt={item.originalPrompt}
                      fill
                      unoptimized={shouldBypassNextImageOptimization(item.imageUrl)}
                      sizes="(max-width: 640px) 100vw, 448px"
                      onLoad={markLoaded}
                      onError={markFailed}
                      className={cn(
                        IMAGE_GENERATION_CARD_STYLES.imageBase,
                        isImageLoaded
                          ? IMAGE_GENERATION_CARD_STYLES.imageLoaded
                          : IMAGE_GENERATION_CARD_STYLES.imagePending,
                      )}
                    />
                  </Button>

                  {isImageLoaded ? (
                    <div className={IMAGE_GENERATION_CARD_STYLES.actionsBar}>
                      {onEdit ? (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={onEdit}
                                aria-label="Edit image prompt"
                                className={cn(
                                  IMAGE_SHARED_STYLES.overlayControl,
                                  IMAGE_GENERATION_CARD_STYLES.editBtn,
                                )}
                              >
                                Edit
                              </Button>
                            }
                          />
                          <TooltipContent side="bottom">Edit prompt</TooltipContent>
                        </Tooltip>
                      ) : null}

                      <TooltipIconButton
                        tooltip={shared ? "Link ready" : "Share image"}
                        tooltipSide="bottom"
                        size="icon-sm"
                        onClick={() => void shareImage()}
                        aria-label="Share image"
                        className={IMAGE_SHARED_STYLES.overlayControl}
                      >
                        <ShareIcon className={IMAGE_GENERATION_CARD_STYLES.actionIcon} />
                      </TooltipIconButton>

                      <TooltipIconButton
                        tooltip={copied ? "Copied" : "Copy image"}
                        tooltipSide="bottom"
                        size="icon-sm"
                        onClick={() => void copyImage()}
                        aria-label="Copy image"
                        className={IMAGE_SHARED_STYLES.overlayControl}
                      >
                        <CopyIcon className={IMAGE_GENERATION_CARD_STYLES.actionIcon} />
                      </TooltipIconButton>

                      <TooltipIconButton
                        tooltip="Download full size"
                        tooltipSide="bottom"
                        size="icon-sm"
                        disabled={isDownloading}
                        onClick={() => void downloadImage()}
                        aria-label="Download full-sized image"
                        className={IMAGE_SHARED_STYLES.overlayControl}
                      >
                        <DownloadIcon
                          className={
                            isDownloading
                              ? IMAGE_GENERATION_CARD_STYLES.actionSpinner
                              : IMAGE_GENERATION_CARD_STYLES.actionIcon
                          }
                        />
                      </TooltipIconButton>
                    </div>
                  ) : null}
                </>
              )
            ) : null}
          </>
        )}
      </div>

      {(item.stage === "generating" || item.stage === "uploading") && item.refinedPrompt ? (
        <p className={IMAGE_GENERATION_CARD_STYLES.refinedInline}>
          <span className={IMAGE_GENERATION_CARD_STYLES.refinedLabel}>Refined prompt: </span>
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
            className={IMAGE_GENERATION_CARD_STYLES.refinedToggle}
          >
            <Sparkles className={IMAGE_GENERATION_CARD_STYLES.refinedSparkle} />
            <span>Refined prompt</span>
            <ChevronDown
              className={cn(
                IMAGE_GENERATION_CARD_STYLES.refinedChevron,
                refinedExpanded && IMAGE_GENERATION_CARD_STYLES.refinedChevronOpen,
              )}
            />
          </Button>
          {refinedExpanded ? (
            <div className={IMAGE_GENERATION_CARD_STYLES.refinedBody}>
              <p>{item.refinedPrompt}</p>
              <p className={IMAGE_GENERATION_CARD_STYLES.refinedMeta}>{metaLine}</p>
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
