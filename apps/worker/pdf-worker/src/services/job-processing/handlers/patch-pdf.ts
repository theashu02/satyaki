import {
  applyPdfPatchOperations,
  GeneratedPdfSourceSchema,
  PatchPdfInputSchema,
  PdfValidationError,
  type GeneratedPdfSource,
  type PdfArtifactVersionRecord,
  type PdfJobRecord,
} from "@satyaki/types";
import { sha256Hex } from "@satyaki/db/pdf";
import { makeBlockId } from "../../../common/ids.js";
import { buildTrustedPdfHtml } from "../../html-generation/html-builder.js";
import { verifyRenderedPdf } from "../../pdf-verification/pdf-verifier.js";
import type { PdfJobHandlerContext } from "../types.js";

export async function handlePatchPdf(
  context: PdfJobHandlerContext,
  job: PdfJobRecord,
  leaseToken: string,
  signal: AbortSignal,
): Promise<void> {
  const rawInput = await context.storage.getJson<unknown>(job.inputRef);
  const parsed = PatchPdfInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PdfValidationError(
      "INVALID_BLOCK_TARGET",
      parsed.error.issues[0]?.message ?? "Invalid patch_pdf payload.",
    );
  }

  const input = parsed.data;
  const artifact = await context.repo.getArtifactById(
    job.ownerId,
    input.target.artifactId,
  );
  if (!artifact || artifact.chatId !== job.chatId) {
    throw new PdfValidationError("NOT_FOUND", "Target PDF artifact not found.");
  }
  if (artifact.mode !== "generated") {
    throw new PdfValidationError(
      "INVALID_BLOCK_TARGET",
      "patch_pdf only applies to generated PDFs.",
    );
  }
  if (artifact.latestVersion !== input.target.baseVersion) {
    throw new PdfValidationError(
      "VERSION_CONFLICT",
      `Base version v${input.target.baseVersion} is stale; latest version is v${artifact.latestVersion}.`,
    );
  }

  const baseVer = await context.repo.getArtifactVersion(
    job.ownerId,
    artifact.id,
    input.target.baseVersion,
  );
  if (!baseVer) {
    throw new PdfValidationError("NOT_FOUND", "Base PDF version not found.");
  }

  const baseSourceRaw = await context.storage.getJson<unknown>(baseVer.sourceKey);
  const baseSource = GeneratedPdfSourceSchema.parse(baseSourceRaw);

  const applied = applyPdfPatchOperations(
    baseSource.blocks,
    input.operations,
    makeBlockId,
  );

  if (!applied.changed) {
    await context.repo.completeNoOpJob({
      jobId: job.id,
      leaseToken,
      result: {
        artifactId: artifact.id,
        version: baseVer.version,
        pageCount: baseVer.pageCount,
        title: artifact.title,
        mode: "generated",
        sha256: baseVer.sha256,
        unchanged: true,
      },
    });
    return;
  }

  const nextSource: GeneratedPdfSource = GeneratedPdfSourceSchema.parse({
    ...baseSource,
    blocks: applied.blocks,
  });

  const sourceKey = context.storage.generateAttemptStagedKey({
    jobId: job.id,
    attempt: job.attempt,
    kind: "source",
    ext: "json",
  });
  const fileKey = context.storage.generateAttemptStagedKey({
    jobId: job.id,
    attempt: job.attempt,
    kind: "pdf",
    ext: "pdf",
  });

  await context.storage.putJson(sourceKey, nextSource);
  const enteredRendering = await context.repo.updateJobStage({
    jobId: job.id,
    leaseToken,
    state: "rendering",
    addStagedKeys: [sourceKey, fileKey],
  });
  if (!enteredRendering) return;

  const built = await buildTrustedPdfHtml({
    title: artifact.title,
    source: nextSource,
  });
  const pdfBytes = await context.renderer.renderHtmlToPdf({
    html: built.html,
    assets: built.assets,
    timeoutMs: context.renderTimeoutMs,
    signal,
  });

  const enteredVerifying = await context.repo.updateJobStage({
    jobId: job.id,
    leaseToken,
    state: "verifying",
  });
  if (!enteredVerifying) return;

  const verified = await verifyRenderedPdf({
    pdfBytes,
    title: artifact.title,
    blocks: nextSource.blocks,
    expectedPageCount: input.expectedPageCount,
  });

  await context.storage.putBytes(fileKey, pdfBytes, "application/pdf");

  const nowIso = new Date().toISOString();
  const nextVersion = input.target.baseVersion + 1;
  const sha256 = sha256Hex(pdfBytes);

  const versionRecord: PdfArtifactVersionRecord = {
    artifactId: artifact.id,
    ownerId: job.ownerId,
    chatId: job.chatId,
    version: nextVersion,
    parentVersion: input.target.baseVersion,
    sourceKey,
    fileKey,
    sha256,
    byteLength: pdfBytes.byteLength,
    pageCount: verified.pageCount,
    changeSummary:
      input.changeSummary ??
      `Applied ${input.operations.length} patch operation(s) (v${nextVersion})`,
    jobId: job.id,
    createdAt: nowIso,
  };

  await context.repo.commitNewVersion({
    jobId: job.id,
    leaseToken,
    ownerId: job.ownerId,
    chatId: job.chatId,
    artifactId: artifact.id,
    expectedBaseVersion: input.target.baseVersion,
    version: versionRecord,
    result: {
      artifactId: artifact.id,
      version: nextVersion,
      pageCount: verified.pageCount,
      title: artifact.title,
      mode: "generated",
      sha256,
    },
  });
}
