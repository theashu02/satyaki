import type { DocumentAgentServices } from "@satyaki/ai-agents";
import { t, type Static } from "elysia";

export interface DocumentPdfRoutesDeps {
  services: DocumentAgentServices;
  sessionSecret?: string | null;
}

export type UploadedAttachmentKind = "pdf" | "csv" | "json";

export interface UploadedAttachmentMeta {
  attachmentId: string;
  ownerId: string;
  chatId?: string;
  filename: string;
  mimeType: string;
  kind: UploadedAttachmentKind;
  byteLength: number;
  storageKey: string;
  createdAt: string;
}

export const DocumentIdParamsSchema = t.Object({
  documentId: t.String({ minLength: 1, maxLength: 128 }),
});

export const DocumentVersionParamsSchema = t.Object({
  documentId: t.String({ minLength: 1, maxLength: 128 }),
  version: t.String({ minLength: 1, maxLength: 32 }),
});

export const DocumentDetailsQuerySchema = t.Object({
  chatId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  beforeVersion: t.Optional(t.String()),
  limit: t.Optional(t.String()),
});

export const DocumentFileQuerySchema = t.Object({
  download: t.Optional(t.String()),
  chatId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
});

export const CompileManualBodySchema = t.Object({
  sourceCode: t.String({ minLength: 1 }),
  promptSummary: t.Optional(t.String({ maxLength: 300 })),
  expectedVersion: t.Optional(t.Integer({ minimum: 0, maximum: 100_000 })),
});

export type CompileManualInput = Static<typeof CompileManualBodySchema>;
