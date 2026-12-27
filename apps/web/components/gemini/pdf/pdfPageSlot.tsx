"use client";

import { memo, useCallback } from "react";
import { Page } from "react-pdf";
import { Skeleton } from "@repo/ui/skeleton";
import { PDF_PAGE_SLOT_STYLES } from "@/css/pdf.styles";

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
      className={PDF_PAGE_SLOT_STYLES.slot}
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
              className={PDF_PAGE_SLOT_STYLES.loadingSkeleton}
              style={{ height: estimatedHeight }}
            />
          }
        />
      ) : (
        <div className={PDF_PAGE_SLOT_STYLES.placeholder} style={{ height: estimatedHeight }}>
          Page {pageNumber}
        </div>
      )}
    </div>
  );
});
