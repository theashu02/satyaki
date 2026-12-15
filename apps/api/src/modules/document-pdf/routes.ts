import { Elysia } from "elysia";
import { resolvePdfPrincipal } from "../../common/auth/pdf-session.js";
import {
  parseByteRange,
  SAFE_ID_RE,
  sanitizeFilenameForHeader,
} from "./utils/http.js";
import {
  CompileManualBodySchema,
  DocumentDetailsQuerySchema,
  DocumentFileQuerySchema,
  DocumentIdParamsSchema,
  DocumentVersionParamsSchema,
  type DocumentPdfRoutesDeps,
} from "./model.js";
import {
  getAuthorizedRevision,
  getDocumentWithRevisions,
  parsePositiveVersion,
  sanitizeTexFilenameForHeader,
} from "./services/documents/index.js";
import { DocumentPdfApiError } from "./errors/document-pdf-api-error.js";
import { storeUploadedPdfAttachment } from "./services/attachments/index.js";
import { compileManualTex } from "./services/manual-compilation/index.js";

function jsonError(status: number, errorCode: string, error: string): Response {
  return new Response(JSON.stringify({ errorCode, error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function handleApiError(error: unknown, fallbackMessage: string): Response {
  if (error instanceof DocumentPdfApiError) {
    return jsonError(error.status, error.errorCode, error.message);
  }
  return jsonError(500, "INTERNAL_ERROR", fallbackMessage);
}

export function createDocumentPdfRoutes(deps: DocumentPdfRoutesDeps) {
  const { services, sessionSecret } = deps;

  return new Elysia({
    name: "module:document-pdf",
    prefix: "/artifacts/pdf",
  })
    .post("/upload", async ({ request, set }) => {
      const principal = resolvePdfPrincipal(request, { sessionSecret });
      if (!principal) {
        set.status = 401;
        return { errorCode: "FORBIDDEN", error: "Authentication required." };
      }

      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        set.status = 400;
        return {
          errorCode: "MALFORMED_REQUEST",
          error: "Expected multipart/form-data upload.",
        };
      }

      const rawChatId = String(formData.get("chatId") ?? "").trim();
      if (rawChatId && !SAFE_ID_RE.test(rawChatId)) {
        set.status = 400;
        return {
          errorCode: "INVALID_CHAT_ID",
          error: "Provided chatId is invalid.",
        };
      }

      const fileEntry = formData.get("file");
      if (!(fileEntry instanceof File)) {
        set.status = 400;
        return {
          errorCode: "MISSING_FILE",
          error: "A file field named 'file' is required.",
        };
      }

      try {
        const meta = await storeUploadedPdfAttachment(services, {
          ownerId: principal.ownerId,
          ...(rawChatId ? { chatId: rawChatId } : {}),
          file: fileEntry,
        });
        set.status = 201;
        return {
          ok: true,
          attachmentId: meta.attachmentId,
          filename: meta.filename,
          mimeType: meta.mimeType,
          kind: meta.kind,
          byteLength: meta.byteLength,
          storageKey: meta.storageKey,
        };
      } catch (error) {
        return handleApiError(error, "Failed to store uploaded file.");
      }
    })
    .get(
      "/:documentId",
      async ({ params, query, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }

        const beforeVersion = query.beforeVersion
          ? Number(query.beforeVersion)
          : undefined;
        const limit = query.limit ? Number(query.limit) : undefined;

        try {
          const data = await getDocumentWithRevisions(
            services,
            principal.ownerId,
            params.documentId,
            {
              chatId: query.chatId,
              beforeVersion:
                beforeVersion !== undefined && Number.isInteger(beforeVersion)
                  ? beforeVersion
                  : undefined,
              limit:
                limit !== undefined && Number.isInteger(limit)
                  ? limit
                  : undefined,
            },
          );
          set.headers["cache-control"] = "private, no-store";
          return data;
        } catch (error) {
          return handleApiError(error, "Failed to load PDF document.");
        }
      },
      {
        params: DocumentIdParamsSchema,
        query: DocumentDetailsQuerySchema,
      },
    )
    .get(
      "/:documentId/versions/:version/file",
      async ({ params, query, request }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          return jsonError(401, "FORBIDDEN", "Authentication required.");
        }

        try {
          const versionNumber = parsePositiveVersion(params.version);
          const { document, revision } = await getAuthorizedRevision(
            services,
            principal.ownerId,
            params.documentId,
            versionNumber,
            query.chatId,
          );

          if (!revision.pdfStoragePath) {
            return jsonError(
              404,
              "NOT_FOUND",
              "No compiled PDF binary exists for this revision.",
            );
          }

          const stat = await services.storage.stat(revision.pdfStoragePath);
          if (!stat.exists) {
            return jsonError(
              404,
              "NOT_FOUND",
              "Compiled PDF binary is unavailable in storage.",
            );
          }

          const filename = sanitizeFilenameForHeader(
            document.title,
            revision.version,
          );
          const disposition =
            query.download === "1" || query.download === "true"
              ? `attachment; filename="${filename}"`
              : `inline; filename="${filename}"`;

          const baseHeaders: Record<string, string> = {
            "Content-Type": "application/pdf",
            "Content-Disposition": disposition,
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          };

          const rangeHeader = request.headers.get("range");
          if (rangeHeader) {
            const parsedRange = parseByteRange(rangeHeader, stat.size);
            if (parsedRange === "invalid") {
              return new Response(null, {
                status: 416,
                headers: {
                  ...baseHeaders,
                  "Content-Range": `bytes */${stat.size}`,
                },
              });
            }
            if (parsedRange) {
              const chunk = await services.storage.getByteRange(
                revision.pdfStoragePath,
                parsedRange.start,
                parsedRange.end,
              );
              const copy = new Uint8Array(chunk.bytes.byteLength);
              copy.set(chunk.bytes);
              return new Response(copy, {
                status: 206,
                headers: {
                  ...baseHeaders,
                  "Content-Length": String(copy.byteLength),
                  "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${chunk.totalSize}`,
                },
              });
            }
          }

          const bytes = await services.storage.getBytes(
            revision.pdfStoragePath,
          );
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          return new Response(copy, {
            status: 200,
            headers: {
              ...baseHeaders,
              "Content-Length": String(copy.byteLength),
            },
          });
        } catch (error) {
          return handleApiError(error, "Failed to stream compiled PDF.");
        }
      },
      {
        params: DocumentVersionParamsSchema,
        query: DocumentFileQuerySchema,
      },
    )
    .get(
      "/:documentId/versions/:version/source",
      async ({ params, query, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }

        try {
          const versionNumber = parsePositiveVersion(params.version);
          const { document, revision } = await getAuthorizedRevision(
            services,
            principal.ownerId,
            params.documentId,
            versionNumber,
            query.chatId,
          );
          const filename = sanitizeTexFilenameForHeader(
            document.title,
            revision.version,
          );

          set.headers["content-type"] = "text/plain; charset=utf-8";
          set.headers["content-disposition"] = `inline; filename="${filename}"`;
          set.headers["cache-control"] = "private, no-store";
          set.headers["x-content-type-options"] = "nosniff";
          return revision.sourceCode;
        } catch (error) {
          return handleApiError(error, "Failed to load LaTeX source.");
        }
      },
      {
        params: DocumentVersionParamsSchema,
        query: DocumentFileQuerySchema,
      },
    )
    .post(
      "/:documentId/compile-manual",
      async ({ params, body, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }

        try {
          const outcome = await compileManualTex(services, {
            ownerId: principal.ownerId,
            documentId: params.documentId,
            sourceCode: body.sourceCode,
            promptSummary: body.promptSummary,
            expectedVersion: body.expectedVersion,
            signal: request.signal,
          });
          set.status = outcome.status;
          return outcome.body;
        } catch (error) {
          return handleApiError(error, "Manual LaTeX compilation failed.");
        }
      },
      {
        params: DocumentIdParamsSchema,
        body: CompileManualBodySchema,
      },
    );
}
