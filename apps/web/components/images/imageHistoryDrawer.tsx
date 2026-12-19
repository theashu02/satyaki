"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  AlertCircle,
  Download,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { GeneratedImageRecord } from "@satyaki/types";
import { Button } from "@repo/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@repo/ui/sheet";
import { getImageDownloadUrl } from "@/lib/api";
import { useDeleteImageMutation, useImageHistoryQuery } from "@/hooks/queries";
import { shouldBypassNextImageOptimization } from "./imageUtils";

const ImagePreviewDialog = dynamic(
  () => import("./imagePreviewDialog").then((mod) => mod.ImagePreviewDialog),
  { ssr: false, loading: () => null },
);

interface ImageHistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReusePrompt: (prompt: string) => void;
}

export function ImageHistoryDrawer({
  open,
  onOpenChange,
  onReusePrompt,
}: ImageHistoryDrawerProps) {
  const { data, isLoading, isError, error, refetch } = useImageHistoryQuery({
    limit: 40,
    enabled: open,
  });
  const deleteMutation = useDeleteImageMutation();
  const [previewRecord, setPreviewRecord] =
    useState<GeneratedImageRecord | null>(null);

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
        <SheetContent
          side="right"
          className="flex w-[min(92vw,420px)] flex-col border-l border-gemini-border/60 bg-gemini-sidebar p-0 text-gemini-text"
        >
          <SheetHeader className="border-b border-gemini-border/50 px-5 py-4">
            <SheetTitle className="text-base font-medium text-gemini-text">
              Recent creations
            </SheetTitle>
            <SheetDescription className="text-xs text-gemini-text-muted">
              Generated images saved by your workspace backend
            </SheetDescription>
          </SheetHeader>

          <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
            {isLoading ? (
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="aspect-square animate-pulse rounded-2xl bg-gemini-surface"
                  />
                ))}
              </div>
            ) : isError ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <span className="flex size-10 items-center justify-center rounded-full bg-destructive/15 text-destructive">
                  <AlertCircle className="size-5" />
                </span>
                <p className="max-w-xs text-xs text-gemini-text-muted">
                  {error?.message ?? "Unable to load recent creations."}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void refetch()}
                  className="rounded-full"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Retry</span>
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                <Sparkles className="size-6 text-gemini-text-subtle" />
                <p className="text-sm font-medium text-gemini-text">
                  No saved creations yet
                </p>
                <p className="max-w-60 text-xs text-gemini-text-muted">
                  Images you generate appear here for quick preview, reuse, and
                  download.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {items.map((record) => {
                  const isDeleting =
                    deleteMutation.isPending &&
                    deleteMutation.variables === record.id;
                  return (
                    <div
                      key={record.id}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-gemini-border/50 bg-gemini-surface/60"
                    >
                      <button
                        onClick={() => setPreviewRecord(record)}
                        className="relative aspect-square w-full overflow-hidden bg-gemini-surface-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gemini-accent"
                      >
                        <Image
                          src={record.imageUrl}
                          alt={record.originalPrompt}
                          fill
                          unoptimized={shouldBypassNextImageOptimization(
                            record.imageUrl,
                          )}
                          sizes="180px"
                          className="object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
                        />
                      </button>
                      <div className="flex flex-col gap-2 p-2.5">
                        <p className="line-clamp-2 text-[11.5px] leading-snug text-gemini-text">
                          {record.originalPrompt}
                        </p>
                        <div className="flex items-center justify-between gap-1">
                          <button
                            onClick={() => {
                              onReusePrompt(record.originalPrompt);
                              onOpenChange(false);
                            }}
                            className="rounded-full px-2 py-1 text-[11px] font-medium text-gemini-accent transition-colors hover:bg-gemini-surface-hover"
                          >
                            Reuse
                          </button>
                          <div className="flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => handleDownload(record)}
                              className="rounded-full text-gemini-text-muted hover:text-gemini-text"
                            >
                              <Download className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={isDeleting}
                              onClick={() => deleteMutation.mutate(record.id)}
                              className="rounded-full text-gemini-text-muted hover:text-destructive"
                            >
                              {isDeleting ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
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
