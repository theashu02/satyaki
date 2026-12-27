"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const PAGE_BUFFER = 1;

export function usePdfVirtualPages(zoom: number, onPageCountLoaded?: (count: number) => void) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slotMapRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const visiblePagesRef = useRef<Set<number>>(new Set([1]));

  const [numPages, setNumPages] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(480);
  const [mountedRange, setMountedRange] = useState({ start: 1, end: 3 });

  const handleLoadSuccess = useCallback(
    ({ numPages: loadedPages }: { numPages: number }) => {
      setLoadError(null);
      setNumPages(loadedPages);
      visiblePagesRef.current = new Set([1]);
      setMountedRange({
        start: 1,
        end: Math.min(loadedPages, 1 + PAGE_BUFFER),
      });
      onPageCountLoaded?.(loadedPages);
    },
    [onPageCountLoaded],
  );

  const handleLoadError = useCallback((err: Error) => {
    setLoadError(err instanceof Error ? err.message : "The PDF could not be loaded.");
  }, []);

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
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = visiblePagesRef.current;
        let changed = false;

        for (const entry of entries) {
          const pageNum = Number((entry.target as HTMLElement).dataset.pdfPage);
          if (!Number.isInteger(pageNum)) continue;
          const had = visible.has(pageNum);
          if (entry.isIntersecting && !had) {
            visible.add(pageNum);
            changed = true;
          } else if (!entry.isIntersecting && had) {
            visible.delete(pageNum);
            changed = true;
          }
        }

        if (!changed) return;
        if (visible.size === 0) {
          setMountedRange({
            start: 1,
            end: Math.min(numPages || 3, 1 + PAGE_BUFFER),
          });
          return;
        }
        const minPage = Math.min(...visible);
        const maxPage = Math.max(...visible);
        const start = Math.max(1, minPage - PAGE_BUFFER);
        const end = Math.min(numPages || maxPage + PAGE_BUFFER, maxPage + PAGE_BUFFER);
        setMountedRange((prev) =>
          prev.start === start && prev.end === end ? prev : { start, end },
        );
      },
      { root, rootMargin: "320px 0px", threshold: 0.01 },
    );

    observerRef.current = observer;
    for (const node of slotMapRef.current.values()) {
      observer.observe(node);
    }

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [numPages]);

  const registerSlot = useCallback((pageNumber: number, node: HTMLDivElement | null) => {
    const prev = slotMapRef.current.get(pageNumber);
    if (prev && prev !== node) {
      observerRef.current?.unobserve(prev);
      slotMapRef.current.delete(pageNumber);
    }
    if (node) {
      slotMapRef.current.set(pageNumber, node);
      observerRef.current?.observe(node);
    }
  }, []);

  const pageWidth = Math.max(220, Math.round(containerWidth * zoom));
  const pages = useMemo(() => Array.from({ length: numPages }, (_, i) => i + 1), [numPages]);

  return {
    containerRef,
    loadError,
    pages,
    pageWidth,
    mountedRange,
    registerSlot,
    handleLoadSuccess,
    handleLoadError,
  };
}
