"use client";

import Image from "next/image";
import { Download, ExternalLink, X } from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@repo/ui/dialog";
import { cn } from "@repo/ui/utils";

const OVERLAY_CONTROL_CLASS =
  "rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 hover:text-white focus-visible:ring-white/80";

export interface ImagePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageUrl: string;
  prompt: string;
  isDownloading: boolean;
  onDownload: () => void;
}

export function ImagePreviewDialog({
  open,
  onOpenChange,
  imageUrl,
  prompt,
  isDownloading,
  onDownload,
}: ImagePreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-auto max-w-[92vw] border-0 bg-transparent p-0 shadow-none ring-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{prompt}</DialogTitle>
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
            src={imageUrl}
            alt={prompt}
            fill
            sizes="(max-width: 640px) 88vw, 576px"
            className="object-contain"
          />
          <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
            <a
              href={imageUrl}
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
              onClick={onDownload}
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
  );
}
