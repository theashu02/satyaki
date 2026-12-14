"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { AlertCircle } from "lucide-react";
import { Button } from "@repo/ui/button";
import { DocumentPdfToolbar } from "@repo/ui/document-pdf-toolbar";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { Skeleton } from "@repo/ui/skeleton";
import { useDocumentPdfQuery } from "@/hooks/queries/documents";
import { getDocumentPdfFileUrl } from "@/lib/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  closePdfDocument,
  setActivePdfVersion,
  setPdfViewMode,
  setPdfWorkspaceWidth,
  setPdfWorkspaceZoom,
} from "@/store/slices/pdfWorkspaceSlice";
import {
  ResizableSidePanel,
  useIsDesktopViewport,
} from "../shared/resizableSidePanel";
import { DocumentLatexEditor } from "./documentLatexEditor";

const PdfDocumentCanvas = dynamic(
  () => import("./pdfDocumentCanvas").then((mod) => mod.PdfDocumentCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center p-6">
        <Skeleton className="h-130 w-full max-w-lg rounded-md" />
      </div>
    ),
  },
);

export function DocumentPdfPanel() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((state) => state.pdfWorkspace);
  const [renderedPageCount, setRenderedPageCount] = useState<number | null>(
    null,
  );
  const isDesktop = useIsDesktopViewport();

  const { data, isLoading, error, refetch } = useDocumentPdfQuery({
    documentId: workspace.activeDocumentId,
    chatId: workspace.chatId,
    enabled: workspace.isPanelOpen && Boolean(workspace.activeDocumentId),
  });

  const handleWidthChange = useCallback(
    (width: number) => dispatch(setPdfWorkspaceWidth(width)),
    [dispatch],
  );

  if (!workspace.isPanelOpen || !workspace.activeDocumentId) {
    return null;
  }

  const documentId = workspace.activeDocumentId;
  const latestVersion =
    data?.document.currentVersion ?? workspace.activeVersion ?? 1;
  const resolvedVersion = Math.max(
    1,
    workspace.activeVersion ?? latestVersion,
  );

  const versions =
    data?.versions && data.versions.length > 0
      ? data.versions.map((v) => ({
          version: v.version,
          promptSummary: v.promptSummary,
          templateId: v.templateId,
          status: v.status,
          createdAt: v.createdAt,
        }))
      : [
          {
            version: resolvedVersion,
            promptSummary: `Revision v${resolvedVersion}`,
          },
        ];

  const activeRevision = data?.revisions.find(
    (rev) => rev.version === resolvedVersion,
  );
  const hasCompiledPdf =
    activeRevision !== undefined
      ? Boolean(activeRevision.pdfStoragePath)
      : resolvedVersion >= 1;

  const fileUrl = getDocumentPdfFileUrl(documentId, resolvedVersion, {
    chatId: workspace.chatId ?? undefined,
  });
  const downloadHref = hasCompiledPdf
    ? getDocumentPdfFileUrl(documentId, resolvedVersion, {
        download: true,
        chatId: workspace.chatId ?? undefined,
      })
    : null;

  const panelBody = (
    <div className="flex h-full min-h-0 flex-col bg-gemini-bg text-gemini-text">
      <DocumentPdfToolbar
        title={data?.document.title ?? "PDF Document"}
        templateId={data?.document.templateId}
        activeVersion={resolvedVersion}
        latestVersion={latestVersion}
        versions={versions}
        pageCount={renderedPageCount}
        zoom={workspace.zoom}
        viewMode={workspace.viewMode}
        downloadHref={downloadHref}
        onSelectVersion={(version) => dispatch(setActivePdfVersion(version))}
        onZoomIn={() => dispatch(setPdfWorkspaceZoom(workspace.zoom + 0.15))}
        onZoomOut={() => dispatch(setPdfWorkspaceZoom(workspace.zoom - 0.15))}
        onZoomReset={() => dispatch(setPdfWorkspaceZoom(1))}
        onChangeViewMode={(mode) => dispatch(setPdfViewMode(mode))}
        onClose={() => dispatch(closePdfDocument())}
        className="border-gemini-border bg-gemini-bg"
      />

      <div className="min-h-0 flex-1 overflow-hidden">
        {workspace.viewMode === "latex" ? (
          <DocumentLatexEditor
            key={`${documentId}:v${resolvedVersion}`}
            documentId={documentId}
            version={resolvedVersion}
            expectedLatestVersion={latestVersion}
            chatId={workspace.chatId}
            warnings={activeRevision?.compileWarnings ?? []}
            onCompiledVersion={(nextVersion) => {
              dispatch(setActivePdfVersion(nextVersion));
            }}
            onSwitchToPreview={() => dispatch(setPdfViewMode("preview"))}
          />
        ) : isLoading && !data ? (
          <div className="flex h-full items-center justify-center p-6">
            <Skeleton className="h-130 w-full max-w-lg rounded-md" />
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="flex max-w-sm flex-col items-center gap-3 rounded-md border border-gemini-border bg-gemini-surface p-5 text-center">
              <AlertCircle className="size-5 text-destructive" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-gemini-text">
                  Failed to load PDF document
                </p>
                <p className="text-xs text-gemini-text-muted">{error.message}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => void refetch()}
                className="rounded-md"
              >
                Retry
              </Button>
            </div>
          </div>
        ) : !hasCompiledPdf ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="flex max-w-sm flex-col items-center gap-3 rounded-md border border-gemini-border bg-gemini-surface p-5 text-center">
              <p className="text-sm font-medium text-gemini-text">
                No compiled PDF for v{resolvedVersion}
              </p>
              <p className="text-xs text-gemini-text-muted">
                Inspect or fix the source in the LaTeX tab and recompile.
              </p>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => dispatch(setPdfViewMode("latex"))}
                className="rounded-md"
              >
                Open LaTeX tab
              </Button>
            </div>
          </div>
        ) : (
          <PdfDocumentCanvas
            key={`${documentId}:v${resolvedVersion}`}
            fileUrl={fileUrl}
            zoom={workspace.zoom}
            onPageCountLoaded={setRenderedPageCount}
          />
        )}
      </div>
    </div>
  );

  if (!isDesktop) {
    return (
      <Sheet
        open={workspace.isPanelOpen}
        onOpenChange={(open) => {
          if (!open) dispatch(closePdfDocument());
        }}
      >
        <SheetContent
          side="right"
          showCloseButton={false}
          className="h-dvh w-full max-w-full border-0 p-0 sm:max-w-full"
        >
          <SheetTitle className="sr-only">
            {data?.document.title ?? "PDF Workspace"}
          </SheetTitle>
          {panelBody}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <ResizableSidePanel
      ariaLabel="PDF Workspace"
      resizeLabel="Resize PDF workspace panel"
      width={workspace.panelWidthPx}
      onWidthChange={handleWidthChange}
    >
      {panelBody}
    </ResizableSidePanel>
  );
}
