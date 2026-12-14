import { z } from "zod";

export const AGENT_ARTIFACT_TYPES = [
  "pdf",
  "presentation",
  "document",
  "spreadsheet",
] as const;

export const AgentArtifactTypeSchema = z.enum(AGENT_ARTIFACT_TYPES);

export type AgentArtifactType = (typeof AGENT_ARTIFACT_TYPES)[number];

export const PDF_DOCUMENT_STATUSES = [
  "draft",
  "compiling",
  "ready",
  "error",
] as const;

export const PdfDocumentStatusSchema = z.enum(PDF_DOCUMENT_STATUSES);

export type PdfDocumentStatus = (typeof PDF_DOCUMENT_STATUSES)[number];

export const PdfCompileErrorSchema = z.object({
  line: z.number().int().nullable(),
  message: z.string(),
  context: z.string(),
});

export interface PdfCompileError {
  line: number | null;
  message: string;
  context: string;
}

export const PdfCompileResultSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    pdfBase64: z.string(),
    warnings: z.array(z.string()),
    pageCount: z.number().int().positive().optional(),
  }),
  z.object({
    ok: z.literal(false),
    errors: z.array(PdfCompileErrorSchema),
    rawLogTail: z.string(),
  }),
]);

export type PdfCompileResult =
  | {
      ok: true;
      pdfBase64: string;
      warnings: string[];
      pageCount?: number;
    }
  | {
      ok: false;
      errors: PdfCompileError[];
      rawLogTail: string;
    };

export const PdfVersionSummarySchema = z.object({
  version: z.number().int().positive(),
  promptSummary: z.string(),
  templateId: z.string(),
  status: PdfDocumentStatusSchema,
  createdAt: z.string(),
});

export interface PdfVersionSummary {
  version: number;
  promptSummary: string;
  templateId: string;
  status: PdfDocumentStatus;
  createdAt: string;
}

export const DOCUMENT_AGENT_TOOL_STATUSES = [
  "reading_source",
  "editing_latex",
  "compiling_pdf",
  "fixing_latex",
  "ready",
  "failed",
] as const;

export const DocumentAgentToolStatusSchema = z.enum(
  DOCUMENT_AGENT_TOOL_STATUSES,
);

export type DocumentAgentToolStatus =
  (typeof DOCUMENT_AGENT_TOOL_STATUSES)[number];

export type PdfToolStatus = DocumentAgentToolStatus;

export const DocumentToolStatusEventSchema = z.object({
  documentId: z.string(),
  artifactType: AgentArtifactTypeSchema,
  status: DocumentAgentToolStatusSchema,
  version: z.number().int().positive().optional(),
  title: z.string().optional(),
  templateId: z.string().optional(),
  message: z.string().optional(),
  error: z.string().optional(),
});

export interface DocumentToolStatusEvent {
  documentId: string;
  artifactType: AgentArtifactType;
  status: DocumentAgentToolStatus;
  version?: number;
  title?: string;
  templateId?: string;
  message?: string;
  error?: string;
}

export const ArtifactDocumentSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  userId: z.string(),
  type: AgentArtifactTypeSchema,
  title: z.string(),
  templateId: z.string(),
  currentVersion: z.number().int().nonnegative(),
  status: PdfDocumentStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export interface ArtifactDocument {
  id: string;
  conversationId: string;
  userId: string;
  type: AgentArtifactType;
  title: string;
  templateId: string;
  currentVersion: number;
  status: PdfDocumentStatus;
  createdAt: string;
  updatedAt: string;
}

export const ArtifactRevisionSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  version: z.number().int().positive(),
  sourceCode: z.string(),
  pdfStoragePath: z.string().nullable(),
  promptSummary: z.string(),
  compileWarnings: z.array(z.string()),
  createdAt: z.string(),
});

export interface ArtifactRevision {
  id: string;
  documentId: string;
  version: number;
  sourceCode: string;
  pdfStoragePath: string | null;
  promptSummary: string;
  compileWarnings: string[];
  createdAt: string;
}

export const PDF_LIMITS = {
  maxTitleLength: 200,
  maxUploadBytes: 20 * 1024 * 1024,
} as const;

export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}
