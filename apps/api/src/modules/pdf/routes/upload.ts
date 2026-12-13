import { randomBytes } from "node:crypto";
import { Elysia } from "elysia";
import { hasPdfMagicHeader, PDF_LIMITS } from "@satyaki/types";
import { PdfRepositoryConflictError, sha256Hex } from "@satyaki/db/pdf";
import { resolvePdfPrincipal } from "../../../common/auth/pdf-session.js";
import { SAFE_ID_RE, type PdfRoutesDeps } from "../model.js";

export function createPdfUploadRoutes(deps: PdfRoutesDeps) {
  const { repo, storage, sessionSecret } = deps;
  return new Elysia({ name: "module:pdf-upload" })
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
  ;
}
