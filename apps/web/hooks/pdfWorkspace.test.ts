import { describe, expect, test } from "bun:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DocumentPdfToolbar } from "@repo/ui/document-pdf-toolbar";
import { TooltipProvider } from "@repo/ui/tooltip";
import { DocumentArtifactMessageCard } from "../components/gemini/pdf/documentArtifactMessageCard";
import { DocumentAttachmentChip } from "../components/gemini/pdf/documentAttachmentChip";
import {
  closePdfDocument,
  makeStore,
  openCanvasArtifact,
  openPdfDocument,
  pdfWorkspaceReducer,
  resetForNewChat,
  setActiveConversationId,
  setActivePdfVersion,
  setPdfViewMode,
  setPdfWorkspaceZoom,
  workspaceUiReducer,
} from "../store";
import { getDocumentPdfFileUrl } from "../lib/api";
import { classifyDocumentUploadFile } from ".";
import { parseChatEvent } from "./queries";

function renderWithProviders(
  store: ReturnType<typeof makeStore>,
  node: ReactNode,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return renderToStaticMarkup(
    createElement(QueryClientProvider, {
      client: queryClient,
      children: createElement(Provider, {
        store,
        children: createElement(TooltipProvider, { children: node }),
      }),
    }),
  );
}

describe("PDF Workspace state, parsing & UI components", () => {
  test("pdfWorkspaceSlice manages activeDocumentId, activeVersion, viewMode, zoom, and mutual exclusion", () => {
    let ws = pdfWorkspaceReducer(
      undefined,
      openPdfDocument({
        documentId: "doc_123",
        version: 2,
        chatId: "conv_1",
      }),
    );
    expect(ws).toMatchObject({
      activeDocumentId: "doc_123",
      activeVersion: 2,
      viewMode: "preview",
      isPanelOpen: true,
      chatId: "conv_1",
    });

    ws = pdfWorkspaceReducer(ws, setPdfViewMode("latex"));
    expect(ws.viewMode).toBe("latex");

    ws = pdfWorkspaceReducer(ws, setActivePdfVersion(3));
    expect(ws.activeVersion).toBe(3);

    ws = pdfWorkspaceReducer(ws, setPdfWorkspaceZoom(5));
    expect(ws.zoom).toBe(2);
    ws = pdfWorkspaceReducer(ws, setPdfWorkspaceZoom(0.1));
    expect(ws.zoom).toBe(0.5);

    ws = pdfWorkspaceReducer(
      ws,
      openCanvasArtifact({
        id: "canvas_1",
        title: "Code",
        language: "ts",
        kind: "code",
        content: "const x = 1;",
        updatedAt: Date.now(),
      }),
    );
    expect(ws.isPanelOpen).toBe(false);

    ws = pdfWorkspaceReducer(
      ws,
      openPdfDocument({ documentId: "doc_123", version: 3 }),
    );
    expect(ws.isPanelOpen).toBe(true);

    ws = pdfWorkspaceReducer(ws, setActiveConversationId("conv_2"));
    expect(ws.isPanelOpen).toBe(false);
    expect(ws.activeDocumentId).toBeNull();

    ws = pdfWorkspaceReducer(
      ws,
      openPdfDocument({ documentId: "doc_9", version: 1 }),
    );
    ws = pdfWorkspaceReducer(ws, closePdfDocument());
    expect(ws.isPanelOpen).toBe(false);

    ws = pdfWorkspaceReducer(ws, resetForNewChat());
    expect(ws.activeDocumentId).toBeNull();

    const uiAfterDocOpen = workspaceUiReducer(
      workspaceUiReducer(
        undefined,
        openCanvasArtifact({
          id: "c1",
          title: "Doc",
          language: "md",
          kind: "document",
          content: "hello",
          updatedAt: Date.now(),
        }),
      ),
      openPdfDocument({ documentId: "doc_123", version: 1 }),
    );
    expect(uiAfterDocOpen.isCanvasOpen).toBe(false);
  });

  test("parseChatEvent rejects legacy PDF agent events document_status and document_artifact", () => {
    expect(() =>
      parseChatEvent({
        event: "document_status",
        data: JSON.stringify({
          documentId: "doc_1",
          artifactType: "pdf",
          status: "compiling_pdf",
        }),
      }),
    ).toThrow();

    expect(() =>
      parseChatEvent({
        event: "document_artifact",
        data: {
          documentId: "doc_1",
          version: 2,
          title: "Q3 Report",
          type: "pdf",
        },
      }),
    ).toThrow();
  });

  test("upload file classification and document file URLs work independently of the PDF agent", () => {
    expect(
      classifyDocumentUploadFile({ name: "metrics.csv", type: "text/csv" }),
    ).toBe("csv");
    expect(
      classifyDocumentUploadFile({
        name: "data.json",
        type: "application/json",
      }),
    ).toBe("json");
    expect(
      classifyDocumentUploadFile({
        name: "contract.pdf",
        type: "application/pdf",
      }),
    ).toBe("pdf");
    expect(
      classifyDocumentUploadFile({ name: "photo.png", type: "image/png" }),
    ).toBeNull();

    expect(
      getDocumentPdfFileUrl("doc_1", 2, { download: true, chatId: "conv_doc" }),
    ).toContain("/api/artifacts/pdf/doc_1/versions/2/file?download=1&chatId=conv_doc");
  });

  test("renders clickable legacy document card, toolbar, and upload chip", () => {
    const store = makeStore();

    const cardHtml = renderWithProviders(
      store,
      createElement(DocumentArtifactMessageCard, {
        conversationId: "conv_1",
        artifact: {
          documentId: "doc_1",
          version: 2,
          title: "Annual Brief",
          templateId: "executive-report",
          type: "pdf",
        },
      }),
    );
    expect(cardHtml).toContain("Annual Brief");
    expect(cardHtml).toContain("v2");
    expect(cardHtml).toContain("PDF Ready");
    expect(cardHtml).toContain("executive-report");

    const toolbarHtml = renderWithProviders(
      store,
      createElement(DocumentPdfToolbar, {
        title: "Annual Brief",
        templateId: "executive-report",
        activeVersion: 2,
        latestVersion: 2,
        versions: [
          { version: 2, promptSummary: "Updated financials" },
          { version: 1, promptSummary: "Initial draft" },
        ],
        pageCount: 3,
        zoom: 1.25,
        viewMode: "preview",
        downloadHref: "/api/artifacts/pdf/doc_1/versions/2/file?download=1",
        onSelectVersion: () => {},
        onZoomIn: () => {},
        onZoomOut: () => {},
        onZoomReset: () => {},
        onChangeViewMode: () => {},
        onClose: () => {},
      }),
    );
    expect(toolbarHtml).toContain("Annual Brief");
    expect(toolbarHtml).toContain("v2");
    expect(toolbarHtml).toContain("3 pages");
    expect(toolbarHtml).toContain("125%");
    expect(toolbarHtml).toContain("Preview");
    expect(toolbarHtml).toContain("LaTeX");
    expect(toolbarHtml).toContain("Download PDF");

    const chipHtml = renderWithProviders(
      store,
      createElement(DocumentAttachmentChip, {
        file: {
          id: "att_1",
          name: "revenue.csv",
          size: 512,
          mimeType: "text/csv",
          documentAttachmentId: "att_0123456789abcdef0123",
          documentAttachmentKind: "csv",
          documentUploadStage: "ready",
        },
        onRemove: () => {},
      }),
    );
    expect(chipHtml).toContain("revenue.csv");
    expect(chipHtml).toContain("CSV");
  });
});
