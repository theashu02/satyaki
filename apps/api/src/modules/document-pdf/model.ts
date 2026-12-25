import type {
  DocumentRepository,
  DocumentStorageAdapter,
} from "@satyaki/db/documents";
import type { DocumentJobData } from "@satyaki/knowledge-base";
import { t } from "elysia";

export interface DocumentPdfServices {
  repository: DocumentRepository;
  storage: DocumentStorageAdapter;
}

export interface DocumentPdfRoutesDeps {
  services: DocumentPdfServices;
  sessionSecret?: string | null;
  enqueueDocument?: (data: DocumentJobData) => Promise<unknown>;
}

export type UploadedAttachmentKind = "pdf" | "txt";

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
