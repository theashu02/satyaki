import { describe, expect, test } from "bun:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DocumentPdfToolbar } from "@repo/ui/document-pdf-toolbar";
import { TooltipProvider } from "@repo/ui/tooltip";
import { DocumentArtifactMessageCard } from "../components/gemini/pdf/documentArtifactMessageCard";
import { DocumentAttachmentChip } from "../components/gemini/pdf/documentAttachmentChip";
import { DocumentStatusIndicator } from "../components/gemini/pdf/documentStatusIndicator";
import { getDocumentPdfFileUrl } from "../lib/api";
import { makeStore } from "../store";
import chatStreamReducer, {
  finishStream,
  setDocumentStatus,
  startStream,
} from "../store/chatStreamSlice";
import conversationsReducer, {
  finalizeAssistantMessage,
  prependConversation,
  setAssistantDocumentStatus,
  upsertAssistantDocumentArtifact,
} from "../store/conversationsSlice";
import pdfWorkspaceReducer, {
  closePdfDocument,
  openPdfDocument,
  setActivePdfVersion,
  setPdfViewMode,
  setPdfWorkspaceZoom,
} from "../store/pdfWorkspaceSlice";
import workspaceUiReducer, {
  openCanvasArtifact,
  resetForNewChat,
  setActiveConversationId,
} from "../store/workspaceUiSlice";
import {
  classifyDocumentUploadFile,
  resolveConversationDefaultDocumentId,
} from "./chatStreamHelpers";
import { parseChatEvent } from "./queries/chat";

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

  test("parseChatEvent parses document_status and document_artifact events accurately", () => {
    const statusEvent = parseChatEvent({
      event: "document_status",
      data: JSON.stringify({
        documentId: "doc_1",
        artifactType: "pdf",
        status: "compiling_pdf",
        version: 2,
        title: "Q3 Report",
      }),
    });
    expect(statusEvent).toEqual({
      event: "document_status",
      data: {
        documentId: "doc_1",
        artifactType: "pdf",
        status: "compiling_pdf",
        version: 2,
        title: "Q3 Report",
      },
    });

    const artifactEvent = parseChatEvent({
      event: "document_artifact",
      data: {
        documentId: "doc_1",
        version: 2,
        title: "Q3 Report",
        templateId: "executive-report",
        type: "pdf",
        pdfStoragePath: "documents/doc_1/v2.pdf",
        warnings: ["Overfull \\hbox"],
      },
    });
    expect(artifactEvent).toEqual({
      event: "document_artifact",
      data: {
        documentId: "doc_1",
        version: 2,
        title: "Q3 Report",
        templateId: "executive-report",
        type: "pdf",
        pdfStoragePath: "documents/doc_1/v2.pdf",
        warnings: ["Overfull \\hbox"],
      },
    });
  });

  test("chatStreamSlice, conversationsSlice, and helpers track document revisions cleanly", () => {
    let streamState = chatStreamReducer(
      undefined,
      startStream({ prompt: "Make PDF", modelId: "m1" }),
    );
    streamState = chatStreamReducer(
      streamState,
      setDocumentStatus({
        documentId: "doc_1",
        artifactType: "pdf",
        status: "fixing_latex",
      }),
    );
    expect(streamState.documentStatus?.status).toBe("fixing_latex");

    streamState = chatStreamReducer(streamState, finishStream());
    expect(streamState.documentStatus).toBeNull();

    let convState = conversationsReducer(
      undefined,
      prependConversation({
        id: "conv_doc",
        title: "PDF Chat",
        updatedAt: 1000,
        pinned: false,
        isTemporary: false,
        gemId: null,
        messages: [
          {
            id: "msg_a1",
            role: "assistant",
            content: "",
            createdAt: 1001,
            isStreaming: true,
          },
        ],
      }),
    );

    convState = conversationsReducer(
      convState,
      setAssistantDocumentStatus({
        conversationId: "conv_doc",
        messageId: "msg_a1",
        event: {
          documentId: "doc_1",
          artifactType: "pdf",
          status: "editing_latex",
        },
      }),
    );
    convState = conversationsReducer(
      convState,
      upsertAssistantDocumentArtifact({
        conversationId: "conv_doc",
        messageId: "msg_a1",
        artifact: {
          documentId: "doc_1",
          version: 1,
          title: "Board Deck",
          type: "pdf",
        },
      }),
    );
    convState = conversationsReducer(
      convState,
      upsertAssistantDocumentArtifact({
        conversationId: "conv_doc",
        messageId: "msg_a1",
        artifact: {
          documentId: "doc_1",
          version: 2,
          title: "Board Deck v2",
          type: "pdf",
        },
      }),
    );
    expect(convState.messagesById.msg_a1?.documentArtifacts).toHaveLength(1);
    expect(convState.messagesById.msg_a1?.documentArtifacts?.[0]?.version).toBe(2);

    convState = conversationsReducer(
      convState,
      finalizeAssistantMessage({
        conversationId: "conv_doc",
        messageId: "msg_a1",
      }),
    );
    expect(convState.messagesById.msg_a1?.documentStatus).toBeNull();

    expect(
      resolveConversationDefaultDocumentId({
        messages: [convState.messagesById.msg_a1!],
      }),
    ).toBe("doc_1");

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

  test("renders subtle status indicator, clickable document card, toolbar, and upload chip", () => {
    const store = makeStore();

    const statusHtml = renderWithProviders(
      store,
      createElement(DocumentStatusIndicator, {
        event: {
          documentId: "doc_1",
          artifactType: "pdf",
          status: "compiling_pdf",
          version: 2,
          title: "Annual Brief",
        },
      }),
    );
    expect(statusHtml).toContain('data-document-status="compiling_pdf"');
    expect(statusHtml).toContain("Compiling PDF");
    expect(statusHtml).toContain("v2");
    expect(statusHtml).toContain("rounded-md");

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
