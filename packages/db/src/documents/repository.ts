import { randomBytes } from "node:crypto";
import type {
  AgentArtifactType,
  ArtifactDocument,
  ArtifactRevision,
  PdfDocumentStatus,
} from "@satyaki/types";

export type { ArtifactDocument, ArtifactRevision } from "@satyaki/types";

export type DocumentRepositoryErrorCode =
  | "NOT_FOUND"
  | "VERSION_CONFLICT"
  | "DOCUMENT_ALREADY_EXISTS";

export class DocumentRepositoryError extends Error {
  readonly code: DocumentRepositoryErrorCode;

  constructor(code: DocumentRepositoryErrorCode, message: string) {
    super(message);
    this.name = "DocumentRepositoryError";
    this.code = code;
  }
}

export interface DocumentQueryOptions {
  userId?: string;
}

export interface ListDocumentsOptions {
  userId?: string;
  type?: AgentArtifactType;
  limit?: number;
}

export interface ListRevisionsOptions {
  userId?: string;
  limit?: number;
  beforeVersion?: number;
  order?: "asc" | "desc";
}

export interface CreateArtifactDocumentInput {
  id?: string;
  conversationId: string;
  userId: string;
  type?: AgentArtifactType;
  title: string;
  templateId: string;
  status?: PdfDocumentStatus;
  initialRevision?: {
    id?: string;
    sourceCode: string;
    pdfStoragePath?: string | null;
    promptSummary: string;
    compileWarnings?: string[];
  };
}

export interface SaveNewRevisionInput {
  id?: string;
  documentId: string;
  userId?: string;
  version?: number;
  expectedVersion?: number;
  sourceCode: string;
  pdfStoragePath?: string | null;
  promptSummary: string;
  compileWarnings?: string[];
  status?: PdfDocumentStatus;
  title?: string;
  templateId?: string;
}

export interface DocumentRepository {
  ensureIndexes(): Promise<void>;
  close(): Promise<void>;

  createArtifactDocument(
    input: CreateArtifactDocumentInput,
  ): Promise<ArtifactDocument>;
  getArtifactDocumentById(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null>;
  listArtifactDocumentsByConversation(
    conversationId: string,
    options?: ListDocumentsOptions,
  ): Promise<ArtifactDocument[]>;
  updateArtifactDocumentStatus(
    documentId: string,
    status: PdfDocumentStatus,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null>;

  getLatestRevision(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null>;
  listRevisions(
    documentId: string,
    options?: ListRevisionsOptions,
  ): Promise<ArtifactRevision[]>;
  getRevisionByVersion(
    documentId: string,
    version: number,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null>;
  saveNewRevision(input: SaveNewRevisionInput): Promise<ArtifactRevision>;
}

export function makeDocumentId(): string {
  return `doc_${randomBytes(9).toString("hex")}`;
}

export function makeRevisionId(): string {
  return `rev_${randomBytes(10).toString("hex")}`;
}

export function normalizeRequiredText(value: string, fieldName: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new RangeError(`${fieldName} must be a non-empty string.`);
  }
  return trimmed;
}

export function assertValidRevisionVersion(version: number): number {
  if (!Number.isInteger(version) || version < 1) {
    throw new RangeError("Revision version must be a positive integer.");
  }
  return version;
}

export function clampListLimit(limit?: number): number {
  return Math.max(1, Math.min(limit ?? 50, 200));
}

export function buildDocumentPdfStorageKey(
  documentId: string,
  version: number,
): string {
  const safeDocId =
    documentId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "doc";
  const safeVersion = assertValidRevisionVersion(version);
  const nonce = randomBytes(6).toString("hex");
  return `documents/${safeDocId}/v${safeVersion}-${nonce}.pdf`;
}

export async function createArtifactDocument(
  repo: DocumentRepository,
  input: CreateArtifactDocumentInput,
): Promise<ArtifactDocument> {
  return repo.createArtifactDocument(input);
}

export async function getArtifactDocumentById(
  repo: DocumentRepository,
  documentId: string,
  options?: DocumentQueryOptions,
): Promise<ArtifactDocument | null> {
  return repo.getArtifactDocumentById(documentId, options);
}

export async function listArtifactDocumentsByConversation(
  repo: DocumentRepository,
  conversationId: string,
  options?: ListDocumentsOptions,
): Promise<ArtifactDocument[]> {
  return repo.listArtifactDocumentsByConversation(conversationId, options);
}

export async function updateArtifactDocumentStatus(
  repo: DocumentRepository,
  documentId: string,
  status: PdfDocumentStatus,
  options?: DocumentQueryOptions,
): Promise<ArtifactDocument | null> {
  return repo.updateArtifactDocumentStatus(documentId, status, options);
}

export async function getLatestRevision(
  repo: DocumentRepository,
  documentId: string,
  options?: DocumentQueryOptions,
): Promise<ArtifactRevision | null> {
  return repo.getLatestRevision(documentId, options);
}

export async function listRevisions(
  repo: DocumentRepository,
  documentId: string,
  options?: ListRevisionsOptions,
): Promise<ArtifactRevision[]> {
  return repo.listRevisions(documentId, options);
}

export async function getRevisionByVersion(
  repo: DocumentRepository,
  documentId: string,
  version: number,
  options?: DocumentQueryOptions,
): Promise<ArtifactRevision | null> {
  return repo.getRevisionByVersion(documentId, version, options);
}

export async function saveNewRevision(
  repo: DocumentRepository,
  input: SaveNewRevisionInput,
): Promise<ArtifactRevision> {
  return repo.saveNewRevision(input);
}
