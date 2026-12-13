import {
  applyPdfPatchOperations,
  GeneratedPdfSourceSchema,
  PatchPdfInputSchema,
  PdfValidationError,
} from "@satyaki/types";
import { PdfRepositoryConflictError } from "@satyaki/db/pdf";
import { tool, type ToolSet } from "ai";
import {
  canonicalPayloadHash,
  makeJobId,
  makeScratchBlockId,
  summarizeBlockOutline,
} from "../helpers.js";
import type { PdfToolRuntime } from "../types.js";

const PatchPdfToolInputSchema = PatchPdfInputSchema.omit({
  expectedPageCount: true,
});

export function buildPatchPdfTool(runtime: PdfToolRuntime): ToolSet[string] {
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
      "Apply a single ordered batch of replace/insertAfter/move/remove operations by stable block ID against an inspected generated PDF's latest revision.",
    inputSchema: PatchPdfToolInputSchema,
    execute: async (input) => {
      try {
        ensureWriteBudget();
        const artifact = await resolveAuthorizedArtifact(
          input.target.artifactId,
        );
        if (artifact.mode !== "generated") {
          return {
            ok: false,
            errorCode: "INVALID_BLOCK_TARGET",
            error:
              "This PDF is an uploaded binary document. Use edit_uploaded_pdf for supported form/stamp/page edits or create_pdf to rebuild a separate editable copy.",
          };
        }
        ensureInspectedLatest(artifact, input.target.baseVersion);

        // Synchronously validate block targets against persisted snapshot BEFORE
        // enqueueing a worker job or consuming the turn's write budget.
        const baseVer = await repo.getArtifactVersion(
          ctx.ownerId,
          artifact.id,
          input.target.baseVersion,
        );
        if (!baseVer) {
          return {
            ok: false,
            errorCode: "NOT_FOUND",
            error: `Base revision v${input.target.baseVersion} was not found.`,
          };
        }
        const baseSource = GeneratedPdfSourceSchema.parse(
          await storage.getJson<unknown>(baseVer.sourceKey),
        );
        try {
          const dryRun = applyPdfPatchOperations(
            baseSource.blocks,
            input.operations,
            makeScratchBlockId,
          );
          if (!dryRun.changed) {
            return {
              ok: true,
              unchanged: true,
              artifactId: artifact.id,
              version: baseVer.version,
              state: "ready",
              message:
                "Patch resulted in no content changes; current revision retained.",
            };
          }
        } catch (patchErr) {
          if (patchErr instanceof PdfValidationError) {
            return {
              ok: false,
              errorCode: patchErr.code,
              error: patchErr.message,
              availableBlocks: baseSource.blocks.map(summarizeBlockOutline),
            };
          }
          throw patchErr;
        }

        const payloadHash = canonicalPayloadHash("patch_pdf", input);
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
          operation: "patch_pdf",
          inputRef,
          target: input.target,
        });

        state.writesCount += 1;
        state.queuedJobIds.push(enqueued.job.id);
        ctx.onStageEvent?.({
          jobId: enqueued.job.id,
          operation: "patch_pdf",
          stage: enqueued.job.state,
          artifactId: artifact.id,
          title: artifact.title,
          mode: "generated",
        });

        return {
          ok: true,
          deduplicated: enqueued.deduplicated,
          jobId: enqueued.job.id,
          artifactId: artifact.id,
          baseVersion: input.target.baseVersion,
          state: enqueued.job.state,
          message:
            "PDF patch job queued for rendering and independent verification.",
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
          error: "Failed to enqueue PDF patch job.",
        };
      }
    },
  });
}