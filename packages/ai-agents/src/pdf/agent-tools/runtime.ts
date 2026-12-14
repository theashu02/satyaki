import type { DocumentAgentToolStatus } from "@satyaki/types";
import type { PdfAgentToolDeps, PdfAgentSessionState } from "./types.js";
import { createPdfAgentSessionState } from "./state.js";

export interface PdfAgentToolRuntime {
  deps: PdfAgentToolDeps;
  context: PdfAgentToolDeps["context"];
  services: PdfAgentToolDeps["services"];
  state: PdfAgentSessionState;
  emitStatus: (
    status: DocumentAgentToolStatus,
    details?: {
      version?: number;
      title?: string;
      templateId?: string;
      message?: string;
      error?: string;
    },
  ) => void;
}

export function createPdfAgentToolRuntime(
  deps: PdfAgentToolDeps,
): PdfAgentToolRuntime {
  const { context, services } = deps;
  const state =
    deps.state ??
    createPdfAgentSessionState({
      documentId: context.documentId,
      initialDocument: deps.initialDocument,
      initialRevision: deps.initialRevision,
      maxCompileAttempts: deps.maxCompileAttempts,
      assets: deps.assets,
    });

  const emitStatus: PdfAgentToolRuntime["emitStatus"] = (status, details) => {
    context.onStatus?.(status, {
      artifactType: "pdf",
      documentId: state.documentId ?? context.documentId,
      ...details,
    });
  };

  return { deps, context, services, state, emitStatus };
}
