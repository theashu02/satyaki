import type {
  ArtifactDocument,
  ArtifactRevision,
  PdfCompileError,
  PdfVersionSummary,
} from "@satyaki/types";

export interface DocumentPdfMetadataResponse {
  document: ArtifactDocument;
  revisions: Array<Omit<ArtifactRevision, "sourceCode">>;
  versions: PdfVersionSummary[];
}

export interface ManualCompileSuccessResponse {
  ok: true;
  documentId: string;
  version: number;
  warnings: string[];
  pageCount?: number;
  pdfStoragePath: string;
}

export interface UploadDocumentAttachmentResponse {
  ok: true;
  attachmentId: string;
  filename: string;
  mimeType: string;
  kind: "pdf" | "csv" | "json";
  byteLength: number;
  storageKey: string;
}

export class DocumentCompileFailedError extends Error {
  readonly status: number;
  readonly errors: PdfCompileError[];
  readonly rawLogTail: string;

  constructor(
    message: string,
    options: {
      status?: number;
      errors?: PdfCompileError[];
      rawLogTail?: string;
    } = {},
  ) {
    super(message);
    this.name = "DocumentCompileFailedError";
    this.status = options.status ?? 422;
    this.errors = options.errors ?? [];
    this.rawLogTail = options.rawLogTail ?? "";
  }
}

export const PDF_VIEWER_DOCUMENT_OPTIONS: { readonly withCredentials: boolean } =
  Object.freeze({
    withCredentials: true,
  });
