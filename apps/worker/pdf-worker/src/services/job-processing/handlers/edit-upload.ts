import {
  EditUploadedPdfInputSchema,
  PdfValidationError,
  type PdfArtifactVersionRecord,
  type PdfJobRecord,
} from "@satyaki/types";
import { sha256Hex } from "@satyaki/db/pdf";
import { applyUploadedPdfEdits } from "../../upload-editing/pdf-editor.js";
import { buildPageIndexRecord } from "../../upload-inspection/pdf-inspector.js";
import type { PdfJobHandlerContext } from "../types.js";

export async function handleEditUploadedPdf(
  context: PdfJobHandlerContext,
  job: PdfJobRecord,
  leaseToken: string,
): Promise<void> {
  const rawInput = await context.storage.getJson<unknown>(job.inputRef);
  const parsed = EditUploadedPdfInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PdfValidationError(
      "INVALID_FIELD",
      parsed.error.issues[0]?.message ?? "Invalid edit_uploaded_pdf payload.",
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
  if (artifact.mode !== "uploaded") {
    throw new PdfValidationError(
      "INVALID_FIELD",
      "edit_uploaded_pdf only applies to uploaded PDFs.",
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

  const sourceBytes = await context.storage.getBytes(baseVer.fileKey);
  const fileKey = context.storage.generateAttemptStagedKey({
    jobId: job.id,
    attempt: job.attempt,
    kind: "pdf",
    ext: "pdf",
  });

  const enteredRendering = await context.repo.updateJobStage({
    jobId: job.id,
    leaseToken,
    state: "rendering",
    addStagedKeys: [fileKey],
  });
  if (!enteredRendering) return;

  const edited = await applyUploadedPdfEdits({
    sourcePdfBytes: sourceBytes,
    operations: input.operations,
  });

  const enteredVerifying = await context.repo.updateJobStage({
    jobId: job.id,
    leaseToken,
    state: "verifying",
  });
  if (!enteredVerifying) return;

  await context.storage.putBytes(fileKey, edited.pdfBytes, "application/pdf");

  const nowIso = new Date().toISOString();
  const nextVersion = input.target.baseVersion + 1;
  const sha256 = sha256Hex(edited.pdfBytes);

  const versionRecord: PdfArtifactVersionRecord = {
    artifactId: artifact.id,
    ownerId: job.ownerId,
    chatId: job.chatId,
    version: nextVersion,
    parentVersion: input.target.baseVersion,
    sourceKey: baseVer.sourceKey,
    fileKey,
    sha256,
    byteLength: edited.pdfBytes.byteLength,
    pageCount: edited.inspected.pageCount,
    changeSummary:
      input.changeSummary ??
      `Applied ${input.operations.length} binary PDF edit(s) (v${nextVersion})`,
    jobId: job.id,
    createdAt: nowIso,
  };

  const pageIndex = buildPageIndexRecord({
    ownerId: job.ownerId,
    artifactId: artifact.id,
    version: nextVersion,
    inspected: edited.inspected,
  });

  await context.repo.commitNewVersion({
    jobId: job.id,
    leaseToken,
    ownerId: job.ownerId,
    chatId: job.chatId,
    artifactId: artifact.id,
    expectedBaseVersion: input.target.baseVersion,
    version: versionRecord,
    pageIndex,
    isSigned: edited.inspected.isSigned,
    hasUnsupportedForms: edited.inspected.hasUnsupportedForms,
    result: {
      artifactId: artifact.id,
      version: nextVersion,
      pageCount: edited.inspected.pageCount,
      title: artifact.title,
      mode: "uploaded",
      sha256,
      isSigned: edited.inspected.isSigned,
      hasUnsupportedForms: edited.inspected.hasUnsupportedForms,
      flaggedScanPages: edited.inspected.flaggedScanPages,
    },
  });
}
