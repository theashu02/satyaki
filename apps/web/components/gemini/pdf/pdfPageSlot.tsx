"use client";

import { memo, useCallback } from "react";
import { Page } from "react-pdf";
import { Skeleton } from "@repo/ui/skeleton";

const ESTIMATED_PAGE_ASPECT = 1.414;

interface PdfPageSlotProps {
  pageNumber: number;
  width: number;
  shouldRender: boolean;
  registerSlot: (pageNumber: number, node: HTMLDivElement | null) => void;
}

export const PdfPageSlot = memo(function PdfPageSlot({
  pageNumber,
  width,
  shouldRender,
  registerSlot,
}: PdfPageSlotProps) {
  const estimatedHeight = Math.round(width * ESTIMATED_PAGE_ASPECT);

  const handleRef = useCallback(
    (node: HTMLDivElement | null) => {
      registerSlot(pageNumber, node);
    },
    [pageNumber, registerSlot],
  );

  return (
    <div
      ref={handleRef}
      data-pdf-page={pageNumber}
      className="relative mx-auto flex justify-center overflow-hidden rounded-lg border border-gemini-border bg-white shadow-sm"
      style={{
        width,
        minHeight: shouldRender ? undefined : estimatedHeight,
      }}
    >
      {shouldRender ? (
        <Page
          pageNumber={pageNumber}
          width={width}
          renderTextLayer
          renderAnnotationLayer
          loading={
            <Skeleton
              className="w-full rounded-none"
              style={{ height: estimatedHeight }}
            />
          }
        />
      ) : (
        <div
          className="flex w-full items-center justify-center text-xs text-gemini-text-subtle"
          style={{ height: estimatedHeight }}
        >
          Page {pageNumber}
        </div>
      )}
    </div>
  );
});
