"use client";

import Image from "next/image";
import { Download, ExternalLink, X } from "lucide-react";
import type { ImageAspectRatio } from "@satyaki/types";
import { Button, buttonVariants } from "@repo/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@repo/ui/dialog";
import { cn } from "@repo/ui/utils";
import { getAspectRatioClass, shouldBypassNextImageOptimization } from "@/common/utils/imageUtils";
import { IMAGE_PREVIEW_DIALOG_STYLES, IMAGE_SHARED_STYLES } from "@/css/images.styles";

export interface ImagePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageUrl: string;
  prompt: string;
  aspectRatio?: ImageAspectRatio;
  isDownloading: boolean;
  onDownload: () => void;
}

export function ImagePreviewDialog({
  open,
  onOpenChange,
  imageUrl,
  prompt,
  aspectRatio,
  isDownloading,
  onDownload,
}: ImagePreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={IMAGE_PREVIEW_DIALOG_STYLES.content}>
        <DialogTitle className={IMAGE_PREVIEW_DIALOG_STYLES.srOnly}>{prompt}</DialogTitle>
        <div className={cn(IMAGE_PREVIEW_DIALOG_STYLES.frame, getAspectRatioClass(aspectRatio))}>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close image preview"
                className={cn(
                  IMAGE_SHARED_STYLES.overlayControl,
                  IMAGE_PREVIEW_DIALOG_STYLES.closeBtn,
                )}
              />
            }
          >
            <X className={IMAGE_PREVIEW_DIALOG_STYLES.closeIcon} />
            <span className={IMAGE_PREVIEW_DIALOG_STYLES.srOnly}>Close</span>
          </DialogClose>
          <Image
            src={imageUrl}
            alt={prompt}
            fill
            unoptimized={shouldBypassNextImageOptimization(imageUrl)}
            sizes="(max-width: 640px) 88vw, 576px"
            className={IMAGE_PREVIEW_DIALOG_STYLES.image}
          />
          <div className={IMAGE_PREVIEW_DIALOG_STYLES.actions}>
            <a
              href={imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                IMAGE_SHARED_STYLES.overlayControl,
                IMAGE_PREVIEW_DIALOG_STYLES.actionBtn,
              )}
            >
              <ExternalLink className={IMAGE_PREVIEW_DIALOG_STYLES.actionIcon} />
              <span>Open</span>
            </a>
            <Button
              variant="ghost"
              size="sm"
              disabled={isDownloading}
              onClick={onDownload}
              aria-label="Download full-sized image"
              className={cn(
                IMAGE_SHARED_STYLES.overlayControl,
                IMAGE_PREVIEW_DIALOG_STYLES.actionBtn,
              )}
            >
              <Download className={IMAGE_PREVIEW_DIALOG_STYLES.actionIcon} />
              <span>Download</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
