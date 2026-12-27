"use client";

import { Document, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { AlertCircle } from "lucide-react";
import { Skeleton } from "@repo/ui/skeleton";
import { PDF_DOCUMENT_CANVAS_STYLES } from "@/css/pdf.styles";
import { usePdfVirtualPages } from "@/hooks/pdfHooks/usePdfVirtualPages";
import { PDF_VIEWER_DOCUMENT_OPTIONS } from "@/lib/api";
import { PdfPageSlot } from "./pdfPageSlot";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

const DOCUMENT_LOADING_FALLBACK = (
  <div className={PDF_DOCUMENT_CANVAS_STYLES.loadingWrap}>
    <Skeleton className={PDF_DOCUMENT_CANVAS_STYLES.loadingSkeleton} />
  </div>
);

export interface PdfDocumentCanvasProps {
  fileUrl: string;
  zoom: number;
  onPageCountLoaded?: (count: number) => void;
}

export function PdfDocumentCanvas({ fileUrl, zoom, onPageCountLoaded }: PdfDocumentCanvasProps) {
  const {
    containerRef,
    loadError,
    pages,
    pageWidth,
    mountedRange,
    registerSlot,
    handleLoadSuccess,
    handleLoadError,
  } = usePdfVirtualPages(zoom, onPageCountLoaded);

  return (
    <div ref={containerRef} className={PDF_DOCUMENT_CANVAS_STYLES.scrollContainer}>
      {loadError ? (
        <div className={PDF_DOCUMENT_CANVAS_STYLES.errorCard}>
          <AlertCircle className={PDF_DOCUMENT_CANVAS_STYLES.errorIcon} />
          <p className={PDF_DOCUMENT_CANVAS_STYLES.errorTitle}>Unable to render PDF preview</p>
          <p className={PDF_DOCUMENT_CANVAS_STYLES.errorMessage}>{loadError}</p>
        </div>
      ) : (
        <Document
          file={fileUrl}
          options={PDF_VIEWER_DOCUMENT_OPTIONS}
          loading={DOCUMENT_LOADING_FALLBACK}
          onLoadSuccess={handleLoadSuccess}
          onLoadError={handleLoadError}
          className={PDF_DOCUMENT_CANVAS_STYLES.document}
        >
          {pages.map((pageNumber) => (
            <PdfPageSlot
              key={pageNumber}
              pageNumber={pageNumber}
              width={pageWidth}
              shouldRender={pageNumber >= mountedRange.start && pageNumber <= mountedRange.end}
              registerSlot={registerSlot}
            />
          ))}
        </Document>
      )}
    </div>
  );
}
