import type { ArtifactDocument, ArtifactRevision } from "@satyaki/types";
import type { PdfAgentSessionState } from "./types.js";

const DEFAULT_MAX_COMPILE_ATTEMPTS = 3;

export function createPdfAgentSessionState(options?: {
  documentId?: string;
  initialDocument?: ArtifactDocument | null;
  initialRevision?: ArtifactRevision | null;
  maxCompileAttempts?: number;
  assets?: Record<string, string>;
}): PdfAgentSessionState {
  const doc = options?.initialDocument ?? null;
  const rev = options?.initialRevision ?? null;
  const rawMax = options?.maxCompileAttempts ?? DEFAULT_MAX_COMPILE_ATTEMPTS;
  const maxCompileAttempts = Math.max(1, Math.min(rawMax, 3));

  return {
    documentId: doc?.id ?? options?.documentId ?? null,
    document: doc,
    draftTex: rev?.sourceCode ?? null,
    templateId: doc?.templateId ?? "executive-report",
    title: doc?.title ?? "Untitled Document",
    promptSummary: rev?.promptSummary ?? "Initial draft",
    hasReadTex: false,
    hasDirtyDraft: false,
    compileAttempts: 0,
    maxCompileAttempts,
    lastCompileResult: null,
    savedRevision: null,
    assets: { ...(options?.assets ?? {}) },
  };
}
