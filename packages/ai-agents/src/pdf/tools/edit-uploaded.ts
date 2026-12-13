import {
  EditUploadedPdfInputSchema,
  PDF_PARSER_VERSION,
  PdfValidationError,
} from "@satyaki/types";
import { PdfRepositoryConflictError } from "@satyaki/db/pdf";
import { tool, type ToolSet } from "ai";
import {
  canonicalPayloadHash,
  makeJobId,
  validateUploadOperationsAgainstIndex,
} from "../helpers.js";
import type { PdfToolRuntime } from "../types.js";

export function buildEditUploadedPdfTool(
  runtime: PdfToolRuntime,
): ToolSet[string] {
  const {
    ctx,
    state,
    ensureWriteBudget,
    ensureInspectedLatest,
    resolveAuthorizedArtifact,
  } = runtime;
  const { repo, storage } = ctx.services;

  return tool({
    description:
      "Apply supported AcroForm text/checkbox fills, anchored visible text stamps, or page operations against an inspected uploaded PDF's latest revision. Do NOT use for rewriting flat paragraph text when editableFields is empty — use create_pdf instead.",
    inputSchema: EditUploadedPdfInputSchema,
    execute: async (input) => {
      try {
        ensureWriteBudget();
        const artifact = await resolveAuthorizedArtifact(
          input.target.artifactId,
        );
        if (artifact.mode !== "uploaded") {
          return {
            ok: false,
            errorCode: "INVALID_FIELD",
            error:
              "This PDF is a generated structured document. Use patch_pdf instead.",
          };
        }
        if (artifact.isSigned) {
          return {
            ok: false,
            errorCode: "READ_ONLY_SIGNED_PDF",
            error: "Digitally signed PDFs are read-only and cannot be edited.",
          };
        }
        ensureInspectedLatest(artifact, input.target.baseVersion);

        // Synchronously validate field names & page bounds against the persisted
        // page index BEFORE enqueueing a worker job or consuming writesCount.
        const pageIndex = await repo.getPageIndex(
          ctx.ownerId,
          artifact.id,
          input.target.baseVersion,
          PDF_PARSER_VERSION,
        );
        if (pageIndex) {
          const preCheck = validateUploadOperationsAgainstIndex(
            input.operations,
            pageIndex,
          );
          if (!preCheck.ok) {
            return {
              ok: false,
              errorCode: preCheck.errorCode,
              error: preCheck.error,
              editableFields: preCheck.editableFields,
              hint:
                preCheck.editableFields.length === 0
                  ? "This uploaded PDF has 0 fillable AcroForm fields. To rewrite or update document text/sections (such as a resume or report), call create_pdf with the updated structured blocks derived from read_pdf."
                  : "Use one of the listed editableFields or call create_pdf to rebuild an editable copy.",
            };
          }
        }

        const payloadHash = canonicalPayloadHash("edit_uploaded_pdf", input);
        const existing = await repo.getJobByRequestId(
          ctx.ownerId,
          ctx.chatId,
          ctx.requestId,
        );
        if (existing) {
          if (existing.payloadHash !== payloadHash) {
            return {
              ok: false,
              errorCode: "IDEMPOTENCY_CONFLICT",
              error:
                "This turn requestId was already used for a different PDF command.",
            };
          }
          state.writesCount += 1;
          state.queuedJobIds.push(existing.id);
          return {
            ok: true,
            deduplicated: true,
            jobId: existing.id,
            state: existing.state,
            result: existing.result,
          };
        }

        const jobId = makeJobId();
        const inputRef = storage.generateAttemptStagedKey({
          jobId,
          attempt: 0,
          kind: "input",
          ext: "json",
        });
        await storage.putJson(inputRef, input);

        const enqueued = await repo.enqueueJob({
          id: jobId,
          ownerId: ctx.ownerId,
          chatId: ctx.chatId,
          requestId: ctx.requestId,
          payloadHash,
          operation: "edit_uploaded_pdf",
          inputRef,
          target: input.target,
        });

        state.writesCount += 1;
        state.queuedJobIds.push(enqueued.job.id);
        ctx.onStageEvent?.({
          jobId: enqueued.job.id,
          operation: "edit_uploaded_pdf",
          stage: enqueued.job.state,
          artifactId: artifact.id,
          title: artifact.title,
          mode: "uploaded",
        });

        return {
          ok: true,
          deduplicated: enqueued.deduplicated,
          jobId: enqueued.job.id,
          artifactId: artifact.id,
          baseVersion: input.target.baseVersion,
          state: enqueued.job.state,
          message:
            "Uploaded PDF edit job queued for binary editing and verification.",
        };
      } catch (error) {
        if (
          error instanceof PdfValidationError ||
          error instanceof PdfRepositoryConflictError
        ) {
          return { ok: false, errorCode: error.code, error: error.message };
        }
        return {
          ok: false,
          errorCode: "INTERNAL_ERROR",
          error: "Failed to enqueue uploaded PDF edit job.",
        };
      }
    },
  });
}
