import {
  buildDocumentPdfStorageKey,
  DocumentRepositoryError,
  saveNewRevision,
} from "@satyaki/db/documents";
import {
  LatexCompilerHttpError,
  type DocumentAgentServices,
} from "@satyaki/ai-agents";
import type { PdfCompileError } from "@satyaki/types";
import { DocumentPdfApiError } from "../../errors/document-pdf-api-error.js";
import { getAuthorizedDocument } from "../documents/index.js";

const MAX_MANUAL_TEX_BYTES = 1 * 1024 * 1024;

type ManualCompileResponse =
  | {
      ok: true;
      documentId: string;
      version: number;
      warnings: string[];
      pageCount?: number;
      pdfStoragePath: string;
    }
  | {
      ok: false;
      errors: PdfCompileError[];
      rawLogTail: string;
    };

export async function compileManualTex(
  services: DocumentAgentServices,
  params: {
    ownerId: string;
    documentId: string;
    sourceCode: string;
    promptSummary?: string;
    expectedVersion?: number;
    signal?: AbortSignal;
  },
): Promise<{ status: number; body: ManualCompileResponse }> {
  const doc = await getAuthorizedDocument(
    services,
    params.ownerId,
    params.documentId,
  );

  if (Buffer.byteLength(params.sourceCode, "utf8") > MAX_MANUAL_TEX_BYTES) {
    throw new DocumentPdfApiError(
      413,
      "FILE_TOO_LARGE",
      `LaTeX source exceeds maximum size (${MAX_MANUAL_TEX_BYTES} bytes).`,
    );
  }

  if (
    params.expectedVersion !== undefined &&
    doc.currentVersion !== params.expectedVersion
  ) {
    throw new DocumentPdfApiError(
      409,
      "VERSION_CONFLICT",
      `Expected document version ${params.expectedVersion}, found ${doc.currentVersion}.`,
    );
  }

  let compileResult;
  try {
    compileResult = await services.compiler.compile({
      tex: params.sourceCode,
      signal: params.signal,
    });
  } catch (error) {
    if (params.signal?.aborted) {
      throw error;
    }
    if (error instanceof LatexCompilerHttpError) {
      throw new DocumentPdfApiError(
        error.status && error.status >= 400 && error.status < 500 ? 422 : 502,
        "COMPILER_UNAVAILABLE",
        error.message,
      );
    }
    throw new DocumentPdfApiError(
      502,
      "COMPILER_UNAVAILABLE",
      "LaTeX compiler service is unavailable.",
    );
  }

  if (!compileResult.ok) {
    return {
      status: 422,
      body: {
        ok: false,
        errors: compileResult.errors,
        rawLogTail: compileResult.rawLogTail,
      },
    };
  }

  const pdfBytes = new Uint8Array(
    Buffer.from(compileResult.pdfBase64, "base64"),
  );
  const nextVersion = doc.currentVersion + 1;
  const pdfStoragePath = buildDocumentPdfStorageKey(doc.id, nextVersion);
  await services.storage.putBytes(pdfStoragePath, pdfBytes, "application/pdf");

  try {
    const revision = await saveNewRevision(services.repository, {
      documentId: doc.id,
      userId: params.ownerId,
      expectedVersion: params.expectedVersion ?? doc.currentVersion,
      sourceCode: params.sourceCode,
      pdfStoragePath,
      promptSummary: params.promptSummary?.trim() || "Manual LaTeX edit",
      compileWarnings: compileResult.warnings,
      status: "ready",
    });

    return {
      status: 200,
      body: {
        ok: true,
        documentId: doc.id,
        version: revision.version,
        warnings: revision.compileWarnings,
        ...(compileResult.pageCount !== undefined
          ? { pageCount: compileResult.pageCount }
          : {}),
        pdfStoragePath,
      },
    };
  } catch (error) {
    await services.storage.delete(pdfStoragePath).catch(() => {});
    if (error instanceof DocumentRepositoryError) {
      throw new DocumentPdfApiError(
        error.code === "NOT_FOUND" ? 404 : 409,
        error.code,
        error.message,
      );
    }
    throw error;
  }
}
