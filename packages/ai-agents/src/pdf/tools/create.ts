import { CreatePdfInputSchema, PdfValidationError } from "@satyaki/types";
import { PdfRepositoryConflictError } from "@satyaki/db/pdf";
import { tool, type ToolSet } from "ai";
import { canonicalPayloadHash, makeArtifactId, makeJobId } from "../helpers.js";
import type { PdfToolRuntime } from "../types.js";

const CreatePdfToolInputSchema = CreatePdfInputSchema.omit({
  expectedPageCount: true,
});

export function buildCreatePdfTool(runtime: PdfToolRuntime): ToolSet[string] {
  const { ctx, state, ensureWriteBudget } = runtime;
  const { repo, storage } = ctx.services;

  return tool({
    description:
      "Create a new generated PDF from structured blocks (heading, paragraph, list, table, pageBreak). Enqueues a render/verification job and returns a jobId.",
    inputSchema: CreatePdfToolInputSchema,
    execute: async (input) => {
      try {
        ensureWriteBudget();
        const payloadHash = canonicalPayloadHash("create_pdf", input);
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
                "This turn requestId was already bound to a different PDF command.",
            };
          }
          state.writesCount += 1;
          state.queuedJobIds.push(existing.id);
          ctx.onStageEvent?.({
            jobId: existing.id,
            operation: existing.operation,
            stage: existing.state,
            artifactId:
              existing.result?.artifactId ?? existing.target?.artifactId,
            version: existing.result?.version,
            title: existing.result?.title ?? input.title,
            mode: "generated",
            pageCount: existing.result?.pageCount,
          });
          return {
            ok: true,
            deduplicated: true,
            jobId: existing.id,
            state: existing.state,
            artifactId:
              existing.result?.artifactId ??
              existing.target?.artifactId ??
              null,
            result: existing.result,
          };
        }

        const jobId = makeJobId();
        const artifactId = makeArtifactId();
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
          operation: "create_pdf",
          inputRef,
          target: { artifactId, baseVersion: 1 },
        });

        state.writesCount += 1;
        state.queuedJobIds.push(enqueued.job.id);
        ctx.onStageEvent?.({
          jobId: enqueued.job.id,
          operation: "create_pdf",
          stage: enqueued.job.state,
          artifactId,
          title: input.title,
          mode: "generated",
        });

        return {
          ok: true,
          deduplicated: enqueued.deduplicated,
          jobId: enqueued.job.id,
          artifactId,
          state: enqueued.job.state,
          message:
            "PDF creation job queued for rendering and independent verification.",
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
          error: "Failed to enqueue PDF creation job.",
        };
      }
    },
  });
}
