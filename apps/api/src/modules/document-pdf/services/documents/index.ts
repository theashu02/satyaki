import {
  getArtifactDocumentById,
  getRevisionByVersion,
  listRevisions,
} from "@satyaki/db/documents";
import type {
  ArtifactDocument,
  ArtifactRevision,
  PdfVersionSummary,
} from "@satyaki/types";
import type { DocumentPdfServices } from "../../model.js";
import { SAFE_ID_RE, sanitizeFilenameForHeader } from "../../utils/http.js";
import { DocumentPdfApiError } from "../../errors/document-pdf-api-error.js";

export function sanitizeTexFilenameForHeader(
  title: string,
  version: number,
): string {
  return sanitizeFilenameForHeader(title, version, "tex");
}

export function parsePositiveVersion(rawVersion: string): number {
  const versionNumber = Number(rawVersion);
  if (!Number.isInteger(versionNumber) || versionNumber < 1) {
    throw new DocumentPdfApiError(
      400,
      "INVALID_VERSION",
      "Revision version must be a positive integer.",
    );
  }
  return versionNumber;
}

function assertValidDocumentId(documentId: string): string {
  const trimmed = documentId.trim();
  if (!trimmed || !SAFE_ID_RE.test(trimmed)) {
    throw new DocumentPdfApiError(
      400,
      "INVALID_DOCUMENT_ID",
      "Invalid PDF document ID.",
    );
  }
  return trimmed;
}

export async function getAuthorizedDocument(
  services: DocumentPdfServices,
  ownerId: string,
  documentId: string,
  chatId?: string,
): Promise<ArtifactDocument> {
  const validId = assertValidDocumentId(documentId);
  const doc = await getArtifactDocumentById(services.repository, validId, {
    userId: ownerId,
  });
  if (!doc || (chatId && doc.conversationId !== chatId)) {
    throw new DocumentPdfApiError(404, "NOT_FOUND", "PDF document not found.");
  }
  return doc;
}

export async function getDocumentWithRevisions(
  services: DocumentPdfServices,
  ownerId: string,
  documentId: string,
  options?: { chatId?: string; beforeVersion?: number; limit?: number },
): Promise<{
  document: ArtifactDocument;
  revisions: Array<Omit<ArtifactRevision, "sourceCode">>;
  versions: PdfVersionSummary[];
}> {
  const doc = await getAuthorizedDocument(
    services,
    ownerId,
    documentId,
    options?.chatId,
  );
  const revisions = await listRevisions(services.repository, doc.id, {
    userId: ownerId,
    beforeVersion: options?.beforeVersion,
    limit: options?.limit,
    order: "desc",
  });

  const revisionMetas: Array<Omit<ArtifactRevision, "sourceCode">> = [];
  const versions: PdfVersionSummary[] = [];

  for (const rev of revisions) {
    const { sourceCode: _ignored, ...meta } = rev;
    void _ignored;
    revisionMetas.push(meta);
    versions.push({
      version: rev.version,
      promptSummary: rev.promptSummary,
      templateId: doc.templateId,
      status: rev.pdfStoragePath ? "ready" : doc.status,
      createdAt: rev.createdAt,
    });
  }

  return {
    document: doc,
    revisions: revisionMetas,
    versions,
  };
}

export async function getAuthorizedRevision(
  services: DocumentPdfServices,
  ownerId: string,
  documentId: string,
  version: number,
  chatId?: string,
): Promise<{ document: ArtifactDocument; revision: ArtifactRevision }> {
  const doc = await getAuthorizedDocument(
    services,
    ownerId,
    documentId,
    chatId,
  );
  const revision = await getRevisionByVersion(
    services.repository,
    doc.id,
    version,
    { userId: ownerId },
  );
  if (!revision) {
    throw new DocumentPdfApiError(
      404,
      "NOT_FOUND",
      `Revision v${version} was not found for this PDF document.`,
    );
  }
  return { document: doc, revision };
}
