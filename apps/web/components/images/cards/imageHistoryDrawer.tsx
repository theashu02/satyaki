"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { AlertCircle, Download, Loader2, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import type { GeneratedImageRecord } from "@satyaki/types";
import { Button } from "@repo/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@repo/ui/sheet";
import { shouldBypassNextImageOptimization } from "@/common/utils/imageUtils";
import { IMAGE_HISTORY_DRAWER_STYLES } from "@/css/images.styles";
import { useDeleteImageMutation, useImageHistoryQuery } from "@/hooks/queries";
import { getImageDownloadUrl } from "@/lib/api";

const ImagePreviewDialog = dynamic(
  () => import("./imagePreviewDialog").then((mod) => mod.ImagePreviewDialog),
  { ssr: false, loading: () => null },
);

const SKELETON_INDICES = [0, 1, 2, 3] as const;

interface ImageHistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReusePrompt: (prompt: string) => void;
}

export function ImageHistoryDrawer({ open, onOpenChange, onReusePrompt }: ImageHistoryDrawerProps) {
  const { data, isLoading, isError, error, refetch } = useImageHistoryQuery({
    limit: 40,
    enabled: open,
  });
  const deleteMutation = useDeleteImageMutation();
  const [previewRecord, setPreviewRecord] = useState<GeneratedImageRecord | null>(null);

  const items = data?.items ?? [];

  const handleDownload = (record: GeneratedImageRecord) => {
    const link = document.createElement("a");
    link.href = getImageDownloadUrl(record.id);
    link.rel = "noopener noreferrer";
    link.click();
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className={IMAGE_HISTORY_DRAWER_STYLES.sheetContent}>
          <SheetHeader className={IMAGE_HISTORY_DRAWER_STYLES.header}>
            <SheetTitle className={IMAGE_HISTORY_DRAWER_STYLES.title}>Recent creations</SheetTitle>
            <SheetDescription className={IMAGE_HISTORY_DRAWER_STYLES.description}>
              Generated images saved by your workspace backend
            </SheetDescription>
          </SheetHeader>

          <div className={IMAGE_HISTORY_DRAWER_STYLES.body}>
            {isLoading ? (
              <div className={IMAGE_HISTORY_DRAWER_STYLES.grid}>
                {SKELETON_INDICES.map((idx) => (
                  <div key={idx} className={IMAGE_HISTORY_DRAWER_STYLES.skeletonTile} />
                ))}
              </div>
            ) : isError ? (
              <div className={IMAGE_HISTORY_DRAWER_STYLES.errorState}>
                <span className={IMAGE_HISTORY_DRAWER_STYLES.errorIconWrap}>
                  <AlertCircle className={IMAGE_HISTORY_DRAWER_STYLES.errorIcon} />
                </span>
                <p className={IMAGE_HISTORY_DRAWER_STYLES.errorText}>
                  {error?.message ?? "Unable to load recent creations."}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void refetch()}
                  className={IMAGE_HISTORY_DRAWER_STYLES.retryBtn}
                >
                  <RotateCcw className={IMAGE_HISTORY_DRAWER_STYLES.smallIcon} />
                  <span>Retry</span>
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className={IMAGE_HISTORY_DRAWER_STYLES.emptyState}>
                <Sparkles className={IMAGE_HISTORY_DRAWER_STYLES.emptyIcon} />
                <p className={IMAGE_HISTORY_DRAWER_STYLES.emptyTitle}>No saved creations yet</p>
                <p className={IMAGE_HISTORY_DRAWER_STYLES.emptyDesc}>
                  Images you generate appear here for quick preview, reuse, and download.
                </p>
              </div>
            ) : (
              <div className={IMAGE_HISTORY_DRAWER_STYLES.grid}>
                {items.map((record) => {
                  const isDeleting =
                    deleteMutation.isPending && deleteMutation.variables === record.id;
                  const DeleteIcon = isDeleting ? Loader2 : Trash2;
                  return (
                    <div key={record.id} className={IMAGE_HISTORY_DRAWER_STYLES.card}>
                      <button
                        onClick={() => setPreviewRecord(record)}
                        className={IMAGE_HISTORY_DRAWER_STYLES.thumbBtn}
                      >
                        <Image
                          src={record.imageUrl}
                          alt={record.originalPrompt}
                          fill
                          unoptimized={shouldBypassNextImageOptimization(record.imageUrl)}
                          sizes="180px"
                          className={IMAGE_HISTORY_DRAWER_STYLES.thumbImg}
                        />
                      </button>
                      <div className={IMAGE_HISTORY_DRAWER_STYLES.cardBody}>
                        <p className={IMAGE_HISTORY_DRAWER_STYLES.prompt}>
                          {record.originalPrompt}
                        </p>
                        <div className={IMAGE_HISTORY_DRAWER_STYLES.cardFooter}>
                          <button
                            onClick={() => {
                              onReusePrompt(record.originalPrompt);
                              onOpenChange(false);
                            }}
                            className={IMAGE_HISTORY_DRAWER_STYLES.reuseBtn}
                          >
                            Reuse
                          </button>
                          <div className={IMAGE_HISTORY_DRAWER_STYLES.cardActions}>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => handleDownload(record)}
                              className={IMAGE_HISTORY_DRAWER_STYLES.downloadBtn}
                            >
                              <Download className={IMAGE_HISTORY_DRAWER_STYLES.smallIcon} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={isDeleting}
                              onClick={() => deleteMutation.mutate(record.id)}
                              className={IMAGE_HISTORY_DRAWER_STYLES.deleteBtn}
                            >
                              <DeleteIcon
                                className={
                                  isDeleting
                                    ? IMAGE_HISTORY_DRAWER_STYLES.spinner
                                    : IMAGE_HISTORY_DRAWER_STYLES.smallIcon
                                }
                              />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {previewRecord ? (
        <ImagePreviewDialog
          open={Boolean(previewRecord)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setPreviewRecord(null);
          }}
          imageUrl={previewRecord.imageUrl}
          prompt={previewRecord.originalPrompt}
          aspectRatio={previewRecord.aspectRatio}
          isDownloading={false}
          onDownload={() => handleDownload(previewRecord)}
        />
      ) : null}
    </>
  );
}
