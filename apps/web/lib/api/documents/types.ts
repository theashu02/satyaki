import type {
  ArtifactDocument,
  ArtifactRevision,
  PdfVersionSummary,
} from "@satyaki/types";

export interface DocumentPdfMetadataResponse {
  document: ArtifactDocument;
  revisions: Array<Omit<ArtifactRevision, "sourceCode">>;
  versions: PdfVersionSummary[];
}

export interface UploadDocumentAttachmentResponse {
  ok: true;
  attachmentId: string;
  filename: string;
  mimeType: string;
  kind: "pdf" | "txt" | "csv" | "json";
  byteLength: number;
  storageKey: string;
}

export const PDF_VIEWER_DOCUMENT_OPTIONS: { readonly withCredentials: boolean } =
  Object.freeze({
    withCredentials: true,
  });
