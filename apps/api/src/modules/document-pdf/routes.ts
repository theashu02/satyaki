import path from "node:path";
import { Elysia, status, t } from "elysia";
import { invalidateUserFolderCache } from "@satyaki/knowledge-base";
import { createAuthPlugin } from "../../plugins/auth.js";
import { DocumentPdfApiError } from "./errors/document-pdf-api-error.js";
import {
  DocumentDetailsQuerySchema,
  DocumentFileQuerySchema,
  DocumentIdParamsSchema,
  DocumentVersionParamsSchema,
  type DocumentPdfRoutesDeps,
} from "./model.js";
import { storeUploadedPdfAttachment } from "./services/attachments/index.js";
import { streamDocumentBytes } from "./services/documents/file-stream.js";
import {
  getAuthorizedRevision,
  getDocumentWithRevisions,
  parsePositiveVersion,
  sanitizeTexFilenameForHeader,
} from "./services/documents/index.js";
import { parseByteRange, sanitizeFilenameForHeader } from "./utils/http.js";

const OPTIONAL_SAFE_ID = t.Optional(t.String({ pattern: "^[a-zA-Z0-9._-]{0,128}$" }));

const DocumentUploadBodySchema = t.Object({
  file: t.File(),
  chatId: OPTIONAL_SAFE_ID,
  folderId: OPTIONAL_SAFE_ID,
  userId: OPTIONAL_SAFE_ID,
});

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

const parseOptionalInt = (raw?: string): number | undefined => {
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) ? parsed : undefined;
};

export function createDocumentPdfRoutes(deps: DocumentPdfRoutesDeps) {
  const { services, sessionSecret } = deps;

  const getRevision = (ownerId: string, documentId: string, version: string, chatId?: string) =>
    getAuthorizedRevision(services, ownerId, documentId, parsePositiveVersion(version), chatId);

  return new Elysia({
    name: "module:document-pdf",
    prefix: "/artifacts",
  })
    .use(createAuthPlugin(sessionSecret))
    .guard({ requireAuth: true }, (app) =>
      app
        .post(
          "/doc/upload",
          async ({ body, principal }) => {
            const chatId = body.chatId?.trim() || undefined;
            const folderId = body.folderId?.trim() || undefined;
            const kbUserId = body.userId?.trim() || principal.ownerId;

            const meta = await storeUploadedPdfAttachment(services, {
              ownerId: principal.ownerId,
              ...(chatId && { chatId }),
              file: body.file,
            });

            invalidateUserFolderCache(kbUserId, folderId);

            await deps.enqueueDocument?.({
              storageKey: meta.storageKey,
              fileName: path.extname(meta.filename)
                ? meta.filename
                : `${meta.filename}.${meta.kind}`,
              userId: kbUserId,
              ...(chatId && { chatId }),
              ...(folderId && { folderId }),
            });

            return status(201, {
              ok: true,
              attachmentId: meta.attachmentId,
              filename: meta.filename,
              mimeType: meta.mimeType,
              kind: meta.kind,
              byteLength: meta.byteLength,
              storageKey: meta.storageKey,
            });
          },
          { body: DocumentUploadBodySchema },
        )
        .get(
          "/pdf/:documentId",
          async ({ params, query, principal, set }) => {
            const data = await getDocumentWithRevisions(
              services,
              principal.ownerId,
              params.documentId,
              {
                chatId: query.chatId,
                beforeVersion: parseOptionalInt(query.beforeVersion),
                limit: parseOptionalInt(query.limit),
              },
            );
            set.headers["cache-control"] = PRIVATE_NO_STORE_HEADERS["Cache-Control"];
            return data;
          },
          {
            params: DocumentIdParamsSchema,
            query: DocumentDetailsQuerySchema,
          },
        )
        .get(
          "/pdf/:documentId/versions/:version/file",
          async ({ params, query, request, principal }) => {
            const { document, revision } = await getRevision(
              principal.ownerId,
              params.documentId,
              params.version,
              query.chatId,
            );
            if (!revision.pdfStoragePath) {
              throw new DocumentPdfApiError(
                404,
                "NOT_FOUND",
                "No compiled PDF binary exists for this revision.",
              );
            }

            const stat = await services.storage.stat(revision.pdfStoragePath);
            if (!stat.exists) {
              throw new DocumentPdfApiError(
                404,
                "NOT_FOUND",
                "Compiled PDF binary is unavailable in storage.",
              );
            }

            const filename = sanitizeFilenameForHeader(document.title, revision.version);
            const isDownload = query.download === "1" || query.download === "true";
            const headers: Record<string, string> = {
              ...PRIVATE_NO_STORE_HEADERS,
              "Content-Type": "application/pdf",
              "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${filename}"`,
              "Accept-Ranges": "bytes",
            };

            const rangeHeader = request.headers.get("range");
            const range = rangeHeader ? parseByteRange(rangeHeader, stat.size) : null;
            if (range === "invalid") {
              return new Response(null, {
                status: 416,
                headers: { ...headers, "Content-Range": `bytes */${stat.size}` },
              });
            }

            const start = range?.start ?? 0;
            const end = range?.end ?? stat.size - 1;
            return new Response(
              streamDocumentBytes(
                services.storage,
                revision.pdfStoragePath,
                start,
                end,
                request.signal,
              ),
              {
                status: range ? 206 : 200,
                headers: {
                  ...headers,
                  "Content-Length": String(end - start + 1),
                  ...(range && { "Content-Range": `bytes ${start}-${end}/${stat.size}` }),
                },
              },
            );
          },
          {
            params: DocumentVersionParamsSchema,
            query: DocumentFileQuerySchema,
          },
        )
        .get(
          "/pdf/:documentId/versions/:version/source",
          async ({ params, query, principal, set }) => {
            const { document, revision } = await getRevision(
              principal.ownerId,
              params.documentId,
              params.version,
              query.chatId,
            );
            const filename = sanitizeTexFilenameForHeader(document.title, revision.version);

            set.headers["content-type"] = "text/plain; charset=utf-8";
            set.headers["content-disposition"] = `inline; filename="${filename}"`;
            set.headers["cache-control"] = PRIVATE_NO_STORE_HEADERS["Cache-Control"];
            set.headers["x-content-type-options"] =
              PRIVATE_NO_STORE_HEADERS["X-Content-Type-Options"];
            return revision.sourceCode;
          },
          {
            params: DocumentVersionParamsSchema,
            query: DocumentFileQuerySchema,
          },
        ),
    );
}
