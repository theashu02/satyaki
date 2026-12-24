import { Elysia, status } from "elysia";
import {
  createDocumentQueue,
  enqueueDocument as enqueueKbDocument,
  type DocumentJobData,
} from "@satyaki/knowledge-base";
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
import {
  parseByteRange,
  SAFE_ID_RE,
  sanitizeFilenameForHeader,
} from "./utils/http.js";

function parseOptionalInt(raw?: string): number | undefined {
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) ? parsed : undefined;
}

export function createDocumentPdfRoutes(deps: DocumentPdfRoutesDeps) {
  const { services, sessionSecret } = deps;
  let defaultQueue: ReturnType<typeof createDocumentQueue> | null = null;

  const enqueueUploadedDocument = async (data: DocumentJobData) => {
    if (deps.enqueueDocument) {
      await deps.enqueueDocument(data);
      return;
    }
    if (!Bun.env.VALKEY_URL) return;
    defaultQueue ??= createDocumentQueue();
    await enqueueKbDocument(defaultQueue, data);
  };

  return new Elysia({
    name: "module:document-pdf",
    prefix: "/artifacts/pdf",
  })
    .use(createAuthPlugin(sessionSecret))
    .post(
      "/upload",
      async ({ request, principal }) => {
        let formData: FormData;
        try {
          formData = await request.formData();
        } catch {
          throw new DocumentPdfApiError(
            400,
            "MALFORMED_REQUEST",
            "Expected multipart/form-data upload.",
          );
        }

        const rawChatId = String(formData.get("chatId") ?? "").trim();
        if (rawChatId && !SAFE_ID_RE.test(rawChatId)) {
          throw new DocumentPdfApiError(
            400,
            "INVALID_CHAT_ID",
            "Provided chatId is invalid.",
          );
        }

        const rawFolderId = String(formData.get("folderId") ?? "").trim();
        if (rawFolderId && !SAFE_ID_RE.test(rawFolderId)) {
          throw new DocumentPdfApiError(
            400,
            "INVALID_FOLDER_ID",
            "Provided folderId is invalid.",
          );
        }

        const fileEntry = formData.get("file");
        if (!(fileEntry instanceof File)) {
          throw new DocumentPdfApiError(
            400,
            "MISSING_FILE",
            "A file field named 'file' is required.",
          );
        }

        const meta = await storeUploadedPdfAttachment(services, {
          ownerId: principal.ownerId,
          ...(rawChatId ? { chatId: rawChatId } : {}),
          file: fileEntry,
        });

        await enqueueUploadedDocument({
          storageKey: meta.storageKey,
          fileName: meta.filename,
          ...(rawFolderId ? { folderId: rawFolderId } : {}),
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
      { requireAuth: true },
    )
    .get(
      "/:documentId",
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
        set.headers["cache-control"] = "private, no-store";
        return data;
      },
      {
        requireAuth: true,
        params: DocumentIdParamsSchema,
        query: DocumentDetailsQuerySchema,
      },
    )
    .get(
      "/:documentId/versions/:version/file",
      async ({ params, query, request, principal }) => {
        const versionNumber = parsePositiveVersion(params.version);
        const { document, revision } = await getAuthorizedRevision(
          services,
          principal.ownerId,
          params.documentId,
          versionNumber,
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
        const range = rangeHeader
          ? parseByteRange(rangeHeader, stat.size)
          : null;
        if (range === "invalid") {
          return new Response(null, {
            status: 416,
            headers: {
              ...baseHeaders,
              "Content-Range": `bytes */${stat.size}`,
            },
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
              ...baseHeaders,
              "Content-Length": String(end - start + 1),
              ...(range
                ? { "Content-Range": `bytes ${start}-${end}/${stat.size}` }
                : {}),
            },
          },
        );
      },
      {
        requireAuth: true,
        params: DocumentVersionParamsSchema,
        query: DocumentFileQuerySchema,
      },
    )
    .get(
      "/:documentId/versions/:version/source",
      async ({ params, query, principal, set }) => {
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
      },
      {
        requireAuth: true,
        params: DocumentVersionParamsSchema,
        query: DocumentFileQuerySchema,
      },
    );
}
