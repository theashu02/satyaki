import { Elysia, t } from "elysia";
import { resolvePdfPrincipal } from "../../../common/auth/pdf-session.js";
import { parseByteRange, sanitizeFilenameForHeader, type PdfRoutesDeps } from "../model.js";

export function createPdfFileRoutes(deps: PdfRoutesDeps) {
  const { repo, storage, sessionSecret } = deps;
  return new Elysia({ name: "module:pdf-files" })
    .get(
      "/artifacts/:id/versions/:version/file",
      async ({ params, query, request }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          return new Response(
            JSON.stringify({
              errorCode: "FORBIDDEN",
              error: "Authentication required.",
            }),
            {
              status: 401,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        const versionNumber = Number(params.version);
        if (!Number.isInteger(versionNumber) || versionNumber < 1) {
          return new Response(
            JSON.stringify({
              errorCode: "NOT_FOUND",
              error: "Invalid revision version.",
            }),
            {
              status: 400,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        const artifact = await repo.getArtifactById(
          principal.ownerId,
          params.id,
        );
        if (!artifact) {
          return new Response(
            JSON.stringify({
              errorCode: "NOT_FOUND",
              error: "PDF artifact not found.",
            }),
            {
              status: 404,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        if (query.chatId && artifact.chatId !== query.chatId) {
          return new Response(
            JSON.stringify({
              errorCode: "NOT_FOUND",
              error: "PDF artifact not found.",
            }),
            {
              status: 404,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        const version = await repo.getArtifactVersion(
          principal.ownerId,
          artifact.id,
          versionNumber,
        );
        if (!version) {
          return new Response(
            JSON.stringify({
              errorCode: "NOT_FOUND",
              error: "PDF revision not found.",
            }),
            {
              status: 404,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        const stat = await storage.stat(version.fileKey);
        if (!stat.exists) {
          return new Response(
            JSON.stringify({
              errorCode: "NOT_FOUND",
              error: "PDF file binary is unavailable.",
            }),
            {
              status: 404,
              headers: { "Content-Type": "application/json" },
            },
          );
        }

        const filename = sanitizeFilenameForHeader(
          artifact.title,
          version.version,
        );
        const disposition =
          query.download === "1" || query.download === "true"
            ? `attachment; filename="${filename}"`
            : `inline; filename="${filename}"`;

        const baseHeaders: Record<string, string> = {
          "Content-Type": "application/pdf",
          "Content-Disposition": disposition,
          "Accept-Ranges": "bytes",
          ETag: `"${version.sha256}"`,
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
            const chunk = await storage.getByteRange(
              version.fileKey,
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

        const bytes = await storage.getBytes(version.fileKey);
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        return new Response(copy, {
          status: 200,
          headers: {
            ...baseHeaders,
            "Content-Length": String(copy.byteLength),
          },
        });
      },
      {
        params: t.Object({
          id: t.String({ minLength: 1 }),
          version: t.String({ minLength: 1 }),
        }),
        query: t.Object({
          download: t.Optional(t.String()),
          chatId: t.Optional(t.String()),
        }),
      },
    );
  ;
}
