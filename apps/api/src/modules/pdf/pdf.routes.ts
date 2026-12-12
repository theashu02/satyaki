import { randomBytes } from "node:crypto";
import { Elysia, t } from "elysia";
import {
  hasPdfMagicHeader,
  PDF_LIMITS,
  type PdfArtifactMetadataResponse,
  type PdfJobPublicStatus,
  type PdfJobRecord,
} from "@satyaki/types";
import {
  PdfRepositoryConflictError,
  sha256Hex,
  type PdfRepository,
  type PdfStorageAdapter,
} from "@satyaki/db/pdf";
import { resolvePdfPrincipal } from "./session.js";

export interface PdfRoutesDeps {
  repo: PdfRepository;
  storage: PdfStorageAdapter;
  sessionSecret?: string | null;
}

const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

function sanitizeFilenameForHeader(title: string, version: number): string {
  const base = title
    .replace(/[^\w\s.-]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "document"}-v${version}.pdf`;
}

function toPublicJobStatus(job: PdfJobRecord): PdfJobPublicStatus {
  return {
    jobId: job.id,
    operation: job.operation,
    state: job.state,
    artifactId: job.result?.artifactId ?? job.target?.artifactId ?? null,
    version: job.result?.version ?? null,
    title: job.result?.title ?? null,
    mode: job.result?.mode ?? null,
    pageCount: job.result?.pageCount ?? null,
    ...(job.result?.unchanged !== undefined
      ? { unchanged: job.result.unchanged }
      : {}),
    ...(job.result?.isSigned !== undefined
      ? { isSigned: job.result.isSigned }
      : {}),
    ...(job.result?.hasUnsupportedForms !== undefined
      ? { hasUnsupportedForms: job.result.hasUnsupportedForms }
      : {}),
    ...(job.result?.flaggedScanPages !== undefined
      ? { flaggedScanPages: job.result.flaggedScanPages }
      : {}),
    errorCode: job.errorCode,
    errorMessage: job.errorMessage,
    updatedAt: job.updatedAt,
  };
}

function parseByteRange(
  rangeHeader: string,
  totalSize: number,
): { start: number; end: number } | "invalid" | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return "invalid";
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return "invalid";

  if (!rawStart && rawEnd) {
    const suffixLength = Number(rawEnd);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) return "invalid";
    const start = Math.max(0, totalSize - suffixLength);
    return { start, end: Math.max(start, totalSize - 1) };
  }

  const start = Number(rawStart);
  const end = rawEnd ? Number(rawEnd) : totalSize - 1;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return "invalid";
  }

  return { start, end: Math.min(end, totalSize - 1) };
}

export function createPdfRoutes(deps: PdfRoutesDeps) {
  const { repo, storage, sessionSecret } = deps;

  return new Elysia({ name: "module:pdf" })
    .post(
      "/artifacts/upload",
      async ({ request, set }) => {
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
            errorCode: "MALFORMED_PDF",
            error: "Expected multipart/form-data upload.",
          };
        }

        const rawChatId = String(formData.get("chatId") ?? "").trim();
        if (!rawChatId || !SAFE_ID_RE.test(rawChatId)) {
          set.status = 400;
          return {
            errorCode: "FORBIDDEN",
            error: "A valid chatId is required for PDF uploads.",
          };
        }

        const fileEntry = formData.get("file");
        if (!(fileEntry instanceof File)) {
          set.status = 400;
          return {
            errorCode: "MALFORMED_PDF",
            error: "A PDF file field named 'file' is required.",
          };
        }

        if (fileEntry.size <= 0) {
          set.status = 400;
          return {
            errorCode: "MALFORMED_PDF",
            error: "Uploaded PDF file is empty.",
          };
        }

        if (fileEntry.size > PDF_LIMITS.maxUploadBytes) {
          set.status = 413;
          return {
            errorCode: "FILE_TOO_LARGE",
            error: `Uploaded PDF exceeds maximum allowed size (${PDF_LIMITS.maxUploadBytes} bytes).`,
          };
        }

        const bytes = new Uint8Array(await fileEntry.arrayBuffer());
        if (bytes.byteLength > PDF_LIMITS.maxUploadBytes) {
          set.status = 413;
          return {
            errorCode: "FILE_TOO_LARGE",
            error: `Uploaded PDF exceeds maximum allowed size (${PDF_LIMITS.maxUploadBytes} bytes).`,
          };
        }

        if (!hasPdfMagicHeader(bytes)) {
          set.status = 400;
          return {
            errorCode: "MALFORMED_PDF",
            error: "Uploaded file is not a valid PDF (%PDF- signature missing).",
          };
        }

        const originalFilename = (fileEntry.name || "uploaded.pdf")
          .replace(/[/\\]/g, "_")
          .slice(0, 180);
        const rawTitle = String(formData.get("title") ?? "").trim();
        const title = (
          rawTitle ||
          originalFilename.replace(/\.pdf$/i, "") ||
          "Uploaded PDF"
        ).slice(0, PDF_LIMITS.maxTitleLength);

        const requestId =
          request.headers.get("idempotency-key")?.trim() ||
          String(formData.get("requestId") ?? "").trim() ||
          `upload_${randomBytes(10).toString("hex")}`;

        const fileSha256 = sha256Hex(bytes);
        const payloadHash = sha256Hex(
          `upload_inspect:${rawChatId}:${title}:${fileSha256}`,
        );

        const jobId = `pdfjob_${randomBytes(10).toString("hex")}`;
        const artifactId = `pdf_${randomBytes(9).toString("hex")}`;
        const quarantineFileKey = storage.generateOpaqueKey(
          "quarantine",
          "pdf",
        );
        const inputRef = storage.generateAttemptStagedKey({
          jobId,
          attempt: 0,
          kind: "input",
          ext: "json",
        });

        await storage.putBytes(quarantineFileKey, bytes, "application/pdf");
        await storage.putJson(inputRef, {
          artifactId,
          title,
          quarantineFileKey,
          originalFilename,
        });

        try {
          const enqueued = await repo.enqueueJob({
            id: jobId,
            ownerId: principal.ownerId,
            chatId: rawChatId,
            requestId,
            payloadHash,
            operation: "upload_inspect",
            inputRef,
            target: { artifactId, baseVersion: 1 },
            stagedKeys: [quarantineFileKey],
          });

          if (enqueued.deduplicated) {
            await storage.delete(quarantineFileKey);
            await storage.delete(inputRef);
          }

          set.status = 202;
          return {
            jobId: enqueued.job.id,
            artifactId:
              enqueued.job.result?.artifactId ??
              enqueued.job.target?.artifactId ??
              artifactId,
            status: enqueued.job.state,
            deduplicated: enqueued.deduplicated,
          };
        } catch (error) {
          await storage.delete(quarantineFileKey);
          await storage.delete(inputRef);
          if (error instanceof PdfRepositoryConflictError) {
            set.status = 409;
            return { errorCode: error.code, error: error.message };
          }
          set.status = 500;
          return {
            errorCode: "INTERNAL_ERROR",
            error: "Failed to enqueue PDF upload inspection.",
          };
        }
      },
    )
    .get(
      "/pdf-jobs/:jobId",
      async ({ params, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }
        if (!SAFE_ID_RE.test(params.jobId)) {
          set.status = 400;
          return { errorCode: "NOT_FOUND", error: "Invalid job ID." };
        }

        const job = await repo.getJobById(principal.ownerId, params.jobId);
        if (!job) {
          set.status = 404;
          return { errorCode: "NOT_FOUND", error: "PDF job not found." };
        }

        set.headers["cache-control"] = "private, no-store";
        return toPublicJobStatus(job);
      },
      {
        params: t.Object({ jobId: t.String({ minLength: 1 }) }),
      },
    )
    .get(
      "/artifacts",
      async ({ query, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }
        const chatId = query.chatId?.trim() ?? "";
        if (!chatId || !SAFE_ID_RE.test(chatId)) {
          set.status = 400;
          return { errorCode: "FORBIDDEN", error: "Valid chatId is required." };
        }

        const artifacts = await repo.listArtifactsForChat(
          principal.ownerId,
          chatId,
          50,
        );
        set.headers["cache-control"] = "private, no-store";
        return {
          artifacts: artifacts.map((a) => ({
            id: a.id,
            chatId: a.chatId,
            title: a.title,
            mode: a.mode,
            latestVersion: a.latestVersion,
            isSigned: Boolean(a.isSigned),
            hasUnsupportedForms: Boolean(a.hasUnsupportedForms),
            createdAt: a.createdAt,
            updatedAt: a.updatedAt,
          })),
        };
      },
      {
        query: t.Object({
          chatId: t.String({ minLength: 1 }),
        }),
      },
    )
    .get(
      "/artifacts/:id",
      async ({ params, query, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }

        const artifact = await repo.getArtifactById(
          principal.ownerId,
          params.id,
        );
        if (!artifact) {
          set.status = 404;
          return { errorCode: "NOT_FOUND", error: "PDF artifact not found." };
        }

        if (query.chatId && artifact.chatId !== query.chatId) {
          set.status = 404;
          return { errorCode: "NOT_FOUND", error: "PDF artifact not found." };
        }

        const beforeVersion = query.beforeVersion
          ? Number(query.beforeVersion)
          : undefined;
        const limit = query.limit ? Number(query.limit) : 20;

        const page = await repo.listArtifactVersions(
          principal.ownerId,
          artifact.id,
          {
            beforeVersion:
              beforeVersion !== undefined && Number.isInteger(beforeVersion)
                ? beforeVersion
                : undefined,
            limit: Number.isInteger(limit) ? limit : 20,
          },
        );

        const response: PdfArtifactMetadataResponse = {
          artifact: {
            id: artifact.id,
            chatId: artifact.chatId,
            title: artifact.title,
            mode: artifact.mode,
            latestVersion: artifact.latestVersion,
            isSigned: Boolean(artifact.isSigned),
            hasUnsupportedForms: Boolean(artifact.hasUnsupportedForms),
            createdAt: artifact.createdAt,
            updatedAt: artifact.updatedAt,
          },
          versions: page.versions.map((v) => ({
            version: v.version,
            parentVersion: v.parentVersion,
            pageCount: v.pageCount,
            byteLength: v.byteLength,
            sha256: v.sha256,
            changeSummary: v.changeSummary,
            jobId: v.jobId,
            createdAt: v.createdAt,
          })),
          nextCursor: page.nextCursor,
        };

        set.headers["cache-control"] = "private, no-store";
        return response;
      },
      {
        params: t.Object({ id: t.String({ minLength: 1 }) }),
        query: t.Object({
          chatId: t.Optional(t.String()),
          beforeVersion: t.Optional(t.String()),
          limit: t.Optional(t.String()),
        }),
      },
    )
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
}
