"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { AlertCircle } from "lucide-react";
import { Skeleton } from "@repo/ui/skeleton";
import { PDF_VIEWER_DOCUMENT_OPTIONS } from "@/lib/api";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

const PAGE_BUFFER = 1;
const ESTIMATED_PAGE_ASPECT = 1.414;
const DOCUMENT_LOADING_FALLBACK = (
  <div className="mx-auto flex max-w-lg flex-col gap-4">
    <Skeleton className="h-155 w-full rounded-xl" />
  </div>
);

interface PdfPageSlotProps {
  pageNumber: number;
  width: number;
  shouldRender: boolean;
  registerSlot: (pageNumber: number, node: HTMLDivElement | null) => void;
}

const PdfPageSlot = memo(function PdfPageSlot({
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

export interface PdfDocumentCanvasProps {
  fileUrl: string;
  zoom: number;
  onPageCountLoaded?: (count: number) => void;
}

export function PdfDocumentCanvas({
  fileUrl,
  zoom,
  onPageCountLoaded,
}: PdfDocumentCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slotMapRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const visiblePagesRef = useRef<Set<number>>(new Set([1]));
  const onPageCountLoadedRef = useRef(onPageCountLoaded);

  useEffect(() => {
    onPageCountLoadedRef.current = onPageCountLoaded;
  }, [onPageCountLoaded]);

  const [numPages, setNumPages] = useState<number>(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(480);
  const [mountedRange, setMountedRange] = useState<{ start: number; end: number }>({
    start: 1,
    end: 3,
  });

  const handleLoadSuccess = useCallback(
    ({ numPages: loadedPages }: { numPages: number }) => {
      setLoadError(null);
      setNumPages(loadedPages);
      visiblePagesRef.current = new Set([1]);
      setMountedRange({
        start: 1,
        end: Math.min(loadedPages, 1 + PAGE_BUFFER),
      });
      onPageCountLoadedRef.current?.(loadedPages);
    },
    [],
  );

  const handleLoadError = useCallback((err: Error) => {
    setLoadError(
      err instanceof Error ? err.message : "The PDF could not be loaded.",
    );
  }, []);

  // Measure scroll viewport width cleanly with ResizeObserver (cleaned up on unmount)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const updateWidth = () => {
      const next = Math.max(240, Math.floor(el.clientWidth - 32));
      setContainerWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, []);

  const recomputeMountedRange = useCallback((totalPages: number) => {
    const visible = visiblePagesRef.current;
    if (visible.size === 0) {
      setMountedRange({ start: 1, end: Math.min(totalPages || 3, 1 + PAGE_BUFFER) });
      return;
    }
    let minPage = Infinity;
    let maxPage = 0;
    for (const p of visible) {
      if (p < minPage) minPage = p;
      if (p > maxPage) maxPage = p;
    }
    const start = Math.max(1, minPage - PAGE_BUFFER);
    const end = Math.min(totalPages || maxPage + PAGE_BUFFER, maxPage + PAGE_BUFFER);
    setMountedRange((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end },
    );
  }, []);

  // Track visible pages via IntersectionObserver so only visible pages + small buffer mount
  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const raw = (entry.target as HTMLElement).dataset.pdfPage;
          const pageNum = raw ? Number(raw) : NaN;
          if (!Number.isInteger(pageNum)) continue;
          if (entry.isIntersecting) {
            if (!visiblePagesRef.current.has(pageNum)) {
              visiblePagesRef.current.add(pageNum);
              changed = true;
            }
          } else if (visiblePagesRef.current.has(pageNum)) {
            visiblePagesRef.current.delete(pageNum);
            changed = true;
          }
        }
        if (changed) {
          recomputeMountedRange(numPages);
        }
      },
      {
        root,
        rootMargin: "320px 0px",
        threshold: 0.01,
      },
    );

    observerRef.current = observer;
    for (const node of slotMapRef.current.values()) {
      observer.observe(node);
    }

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [numPages, recomputeMountedRange]);

  const registerSlot = useCallback(
    (pageNumber: number, node: HTMLDivElement | null) => {
      const prev = slotMapRef.current.get(pageNumber);
      if (prev && prev !== node) {
        observerRef.current?.unobserve(prev);
        slotMapRef.current.delete(pageNumber);
      }
      if (node) {
        slotMapRef.current.set(pageNumber, node);
        observerRef.current?.observe(node);
      }
    },
    [],
  );

  const pageWidth = Math.max(220, Math.round(containerWidth * zoom));
  const pages = useMemo(
    () => Array.from({ length: numPages }, (_, i) => i + 1),
    [numPages],
  );

  return (
    <div
      ref={containerRef}
      className="no-scrollbar h-full w-full overflow-auto bg-gemini-surface/50 p-3"
    >
      {loadError ? (
        <div className="mx-auto mt-10 flex max-w-sm flex-col items-center gap-2 rounded-2xl border border-gemini-border bg-gemini-surface p-6 text-center">
          <AlertCircle className="size-6 text-destructive" />
          <p className="text-sm font-medium text-gemini-text">
            Unable to render PDF preview
          </p>
          <p className="text-xs text-gemini-text-muted">{loadError}</p>
        </div>
      ) : (
        <Document
          file={fileUrl}
          options={PDF_VIEWER_DOCUMENT_OPTIONS}
          loading={DOCUMENT_LOADING_FALLBACK}
          onLoadSuccess={handleLoadSuccess}
          onLoadError={handleLoadError}
          className="flex flex-col items-center gap-4"
        >
          {pages.map((pageNumber) => (
            <PdfPageSlot
              key={pageNumber}
              pageNumber={pageNumber}
              width={pageWidth}
              shouldRender={
                pageNumber >= mountedRange.start &&
                pageNumber <= mountedRange.end
              }
              registerSlot={registerSlot}
            />
          ))}
        </Document>
      )}
    </div>
  );
}
