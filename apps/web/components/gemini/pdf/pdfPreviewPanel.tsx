"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { PdfViewerToolbar } from "@repo/ui/pdf-viewer-toolbar";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { Skeleton } from "@repo/ui/skeleton";
import { usePdfArtifactQuery } from "@/hooks/queries/pdf";
import { getPdfVersionFileUrl } from "@/lib/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  closePdfViewer,
  setPdfPanelWidth,
  setPdfSelectedVersion,
  setPdfZoom,
} from "@/store/workspaceUiSlice";

const PdfDocumentCanvas = dynamic(
  () => import("./pdfDocumentCanvas").then((mod) => mod.PdfDocumentCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center p-6">
        <Skeleton className="h-130 w-full max-w-lg rounded-xl" />
      </div>
    ),
  },
);

function useIsDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
    };
  }, []);

  return isDesktop;
}

function PdfPreviewInner() {
  const dispatch = useAppDispatch();
  const viewer = useAppSelector((state) => state.workspaceUi.pdfViewer);
  const [renderedPageCount, setRenderedPageCount] = useState<number | null>(
    null,
  );
  const resizeCleanupRef = useRef<(() => void) | null>(null);

  const { data, isLoading, error } = usePdfArtifactQuery({
    artifactId: viewer.artifactId,
    chatId: viewer.chatId,
    enabled: viewer.isOpen && Boolean(viewer.artifactId),
  });

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
      resizeCleanupRef.current = null;
    };
  }, []);

  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = viewer.panelWidthPx;

      const onMove = (moveEvent: PointerEvent) => {
        const delta = startX - moveEvent.clientX;
        dispatch(setPdfPanelWidth(startWidth + delta));
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", cleanup);
        window.removeEventListener("pointercancel", cleanup);
        resizeCleanupRef.current = null;
      };

      resizeCleanupRef.current?.();
      resizeCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerup", cleanup, { once: true });
      window.addEventListener("pointercancel", cleanup, { once: true });
    },
    [dispatch, viewer.panelWidthPx],
  );

  const isDesktop = useIsDesktopViewport();

  if (!viewer.isOpen || !viewer.artifactId) {
    return null;
  }

  const latestVersion = data?.artifact.latestVersion ?? viewer.selectedVersion ?? 1;
  const activeVersion = viewer.selectedVersion ?? latestVersion;
  const versions =
    data?.versions.map((v) => ({
      version: v.version,
      pageCount: v.pageCount,
      changeSummary: v.changeSummary,
    })) ??
    [{ version: activeVersion, pageCount: renderedPageCount ?? 1, changeSummary: `v${activeVersion}` }];

  const selectedVersionMeta = data?.versions.find(
    (v) => v.version === activeVersion,
  );
  const fileUrl = getPdfVersionFileUrl(viewer.artifactId, activeVersion, {
    chatId: viewer.chatId ?? undefined,
  });
  const downloadHref = getPdfVersionFileUrl(viewer.artifactId, activeVersion, {
    download: true,
    chatId: viewer.chatId ?? undefined,
  });

  const body = (
    <div className="flex h-full min-h-0 flex-col bg-gemini-bg text-gemini-text">
      <PdfViewerToolbar
        title={data?.artifact.title ?? "PDF Document"}
        mode={data?.artifact.mode}
        isSigned={data?.artifact.isSigned}
        selectedVersion={activeVersion}
        latestVersion={latestVersion}
        versions={versions}
        pageCount={selectedVersionMeta?.pageCount ?? renderedPageCount}
        zoom={viewer.zoom}
        downloadHref={downloadHref}
        onSelectVersion={(v) => dispatch(setPdfSelectedVersion(v))}
        onZoomIn={() => dispatch(setPdfZoom(viewer.zoom + 0.15))}
        onZoomOut={() => dispatch(setPdfZoom(viewer.zoom - 0.15))}
        onZoomReset={() => dispatch(setPdfZoom(1))}
        onClose={() => dispatch(closePdfViewer())}
        className="border-gemini-border bg-gemini-bg"
      />

      <div className="min-h-0 flex-1 overflow-hidden">
        {isLoading && !data ? (
          <div className="flex h-full items-center justify-center p-6">
            <Skeleton className="h-130 w-full max-w-lg rounded-xl" />
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center p-6 text-sm text-destructive">
            {error.message}
          </div>
        ) : (
          <PdfDocumentCanvas
            key={`${viewer.artifactId}:v${activeVersion}`}
            fileUrl={fileUrl}
            zoom={viewer.zoom}
            onPageCountLoaded={setRenderedPageCount}
          />
        )}
      </div>
    </div>
  );

  if (!isDesktop) {
    return (
      <Sheet
        open={viewer.isOpen}
        onOpenChange={(open) => {
          if (!open) dispatch(closePdfViewer());
        }}
      >
        <SheetContent
          side="right"
          showCloseButton={false}
          className="h-dvh w-full max-w-full border-0 p-0 sm:max-w-full"
        >
          <SheetTitle className="sr-only">
            {data?.artifact.title ?? "PDF Preview"}
          </SheetTitle>
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      aria-label="PDF Preview"
      style={{ width: viewer.panelWidthPx }}
      className="relative hidden h-full shrink-0 border-l border-gemini-border bg-gemini-bg lg:flex lg:flex-col"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize PDF preview"
        onPointerDown={handleResizePointerDown}
        className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize transition-colors hover:bg-gemini-accent/30"
      />
      {body}
    </aside>
  );
}

export function PdfPreviewPanel() {
  return <PdfPreviewInner />;
}
