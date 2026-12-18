import { getModel } from "@satyaki/ai";
import { createPdfAgent, type AgentExecutionContext } from "@satyaki/ai-agents";
import type {
  ArtifactDocument,
  ArtifactRevision,
  CompareEvent,
} from "@satyaki/types";
import type { EmitCompareEvent } from "../event-stream.js";
import type { LatexPdfCandidateContext } from "./types.js";

export function createPdfSession(params: {
  context: LatexPdfCandidateContext;
  modelId: string;
  disableReasoning: boolean;
  signal: AbortSignal;
  emit: EmitCompareEvent;
}) {
  const { context, modelId, disableReasoning, signal, emit } = params;
  const agent = createPdfAgent({
    model: context.modelOverride ?? getModel(modelId, { disableReasoning }),
    services: context.services,
    resolveUploadedPdf: context.resolveUploadedPdf,
  });
  let documentId = context.activeArtifactId ?? "";
  const execution: AgentExecutionContext = {
    documentId: context.activeArtifactId,
    conversationId: context.chatId,
    userId: context.ownerId,
    requestId: context.requestId,
    abortSignal: signal,
    onStatus(status, details) {
      if (signal.aborted) return;
      documentId = details?.documentId ?? documentId;
      void emit({
        event: "document_status",
        data: {
          ...details,
          documentId,
          artifactType: "pdf",
          status,
        },
      });
    },
  };
  return { agent, execution };
}

export function documentArtifactEvent(
  document: ArtifactDocument,
  revision: ArtifactRevision,
): CompareEvent {
  return {
    event: "document_artifact",
    data: {
      documentId: document.id,
      version: revision.version,
      title: document.title,
      templateId: document.templateId,
      type: document.type,
      pdfStoragePath: revision.pdfStoragePath,
      warnings: revision.compileWarnings,
    },
  };
}
