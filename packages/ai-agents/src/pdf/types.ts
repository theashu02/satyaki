import type { ToolSet } from "ai";
import type { PdfArtifactRecord, PdfStageEventData } from "@satyaki/types";
import type { PdfRepository, PdfStorageAdapter } from "@satyaki/db/pdf";

export interface PdfToolServices {
  repo: PdfRepository;
  storage: PdfStorageAdapter;
}

export interface PdfAgentTurnContext {
  ownerId: string;
  chatId: string;
  requestId: string;
  activeArtifactId?: string;
  selectedVersion?: number;
  maxWritesPerTurn?: number;
  services: PdfToolServices;
  onStageEvent?: (event: PdfStageEventData) => void;
  onUntrustedDocumentRead?: () => void;
}

export interface PdfToolState {
  writesCount: number;
  hasReadUntrustedPdf: boolean;
  inspectedRevisions: Map<string, number>;
  queuedJobIds: string[];
}

export interface PdfToolBundle {
  tools: ToolSet;
  toolNames: string[];
  systemGuidance: string;
  state: PdfToolState;
}

export interface PdfToolRuntime {
  ctx: PdfAgentTurnContext;
  state: PdfToolState;
  resolveAuthorizedArtifact: (artifactId: string) => Promise<PdfArtifactRecord>;
  ensureWriteBudget: () => void;
  ensureInspectedLatest: (
    artifact: PdfArtifactRecord,
    baseVersion: number,
  ) => void;
}

export const PDF_TOOL_NAMES = {
  create: "create_pdf",
  read: "read_pdf",
  patch: "patch_pdf",
  editUploaded: "edit_uploaded_pdf",
} as const;

export const PDF_TOOL_NAME_SET = new Set<string>(Object.values(PDF_TOOL_NAMES));
