"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { AlertCircle } from "lucide-react";
import { Button } from "@repo/ui/button";
import { DocumentPdfToolbar } from "@repo/ui/document-pdf-toolbar";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { Skeleton } from "@repo/ui/skeleton";
import { DOCUMENT_PDF_PANEL_STYLES } from "@/css/pdf.styles";
import { useDocumentPdfQuery } from "@/hooks/queries";
import { getDocumentPdfFileUrl } from "@/lib/api";
import {
  closePdfDocument,
  setActivePdfVersion,
  setPdfViewMode,
  setPdfWorkspaceWidth,
  setPdfWorkspaceZoom,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useIsDesktopViewport } from "@/hooks/sharedHooks/useIsDesktopViewport";
import { ResizableSidePanel } from "../shared/resizableSidePanel";
import { DocumentLatexSourceViewer } from "./documentLatexSourceViewer";

const PDF_CANVAS_SKELETON = (
  <div className={DOCUMENT_PDF_PANEL_STYLES.skeletonWrap}>
    <Skeleton className={DOCUMENT_PDF_PANEL_STYLES.skeletonBox} />
  </div>
);

const PdfDocumentCanvas = dynamic(
  () => import("./pdfDocumentCanvas").then((mod) => mod.PdfDocumentCanvas),
  { ssr: false, loading: () => PDF_CANVAS_SKELETON },
);

function PanelStateCard({
  title,
  description,
  actionLabel,
  onAction,
  isError = false,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  isError?: boolean;
}) {
  return (
    <div className={DOCUMENT_PDF_PANEL_STYLES.stateRoot}>
      <div className={DOCUMENT_PDF_PANEL_STYLES.stateCard}>
        {isError ? <AlertCircle className={DOCUMENT_PDF_PANEL_STYLES.stateIcon} /> : null}
        <div className={DOCUMENT_PDF_PANEL_STYLES.stateTextWrap}>
          <p className={DOCUMENT_PDF_PANEL_STYLES.stateTitle}>{title}</p>
          <p className={DOCUMENT_PDF_PANEL_STYLES.stateDesc}>{description}</p>
        </div>
        <Button
          variant="outline"
          size="xs"
          onClick={onAction}
          className={DOCUMENT_PDF_PANEL_STYLES.stateBtn}
        >
          {actionLabel}
        </Button>
      </div>
    </div>
  );
}

export function DocumentPdfPanel() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((state) => state.pdfWorkspace);
  const [renderedPageCount, setRenderedPageCount] = useState<number | null>(null);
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
  const latestVersion = data?.document.currentVersion ?? workspace.activeVersion ?? 1;
  const resolvedVersion = Math.max(1, workspace.activeVersion ?? latestVersion);

  const versions = data?.versions.length
    ? data.versions
    : [{ version: resolvedVersion, promptSummary: `Revision v${resolvedVersion}` }];

  const activeRevision = data?.revisions.find((rev) => rev.version === resolvedVersion);
  const hasCompiledPdf =
    activeRevision !== undefined ? Boolean(activeRevision.pdfStoragePath) : resolvedVersion >= 1;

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
    <div className={DOCUMENT_PDF_PANEL_STYLES.root}>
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
        className={DOCUMENT_PDF_PANEL_STYLES.toolbar}
      />

      <div className={DOCUMENT_PDF_PANEL_STYLES.body}>
        {workspace.viewMode === "latex" ? (
          <DocumentLatexSourceViewer
            key={`${documentId}:v${resolvedVersion}`}
            documentId={documentId}
            version={resolvedVersion}
            chatId={workspace.chatId}
            warnings={activeRevision?.compileWarnings ?? []}
          />
        ) : isLoading && !data ? (
          PDF_CANVAS_SKELETON
        ) : error ? (
          <PanelStateCard
            isError
            title="Failed to load PDF document"
            description={error.message}
            actionLabel="Retry"
            onAction={() => void refetch()}
          />
        ) : !hasCompiledPdf ? (
          <PanelStateCard
            title={`No compiled PDF for v${resolvedVersion}`}
            description="Inspect the document source in the LaTeX tab."
            actionLabel="Open LaTeX tab"
            onAction={() => dispatch(setPdfViewMode("latex"))}
          />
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
          className={DOCUMENT_PDF_PANEL_STYLES.sheetContent}
        >
          <SheetTitle className={DOCUMENT_PDF_PANEL_STYLES.srOnly}>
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
