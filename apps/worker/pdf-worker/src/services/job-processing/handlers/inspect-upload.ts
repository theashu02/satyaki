import {
  type PdfArtifactRecord,
  type PdfArtifactVersionRecord,
  type PdfJobRecord,
  type UploadedPdfSource,
} from "@satyaki/types";
import { sha256Hex } from "@satyaki/db/pdf";
import {
  buildPageIndexRecord,
  inspectUploadedPdf,
} from "../../upload-inspection/pdf-inspector.js";
import type { PdfJobHandlerContext, UploadInspectInputPayload } from "../types.js";

export async function handleUploadInspect(
  context: PdfJobHandlerContext,
  job: PdfJobRecord,
  leaseToken: string,
): Promise<void> {
  const payload = await context.storage.getJson<UploadInspectInputPayload>(
    job.inputRef,
  );
  const quarantineBytes = await context.storage.getBytes(
    payload.quarantineFileKey,
  );

  const enteredVerifying = await context.repo.updateJobStage({
    jobId: job.id,
    leaseToken,
    state: "verifying",
    addStagedKeys: [payload.quarantineFileKey],
  });
  if (!enteredVerifying) return;

  const inspected = await inspectUploadedPdf(quarantineBytes);

  const fileKey = context.storage.generateAttemptStagedKey({
    jobId: job.id,
    attempt: job.attempt,
    kind: "upload",
    ext: "pdf",
  });
  const sourceKey = context.storage.generateAttemptStagedKey({
    jobId: job.id,
    attempt: job.attempt,
    kind: "source",
    ext: "json",
  });

  const uploadSource: UploadedPdfSource = {
    mode: "uploaded",
    originalFileKey: fileKey,
  };

  await context.storage.putBytes(fileKey, quarantineBytes, "application/pdf");
  await context.storage.putJson(sourceKey, uploadSource);

  await context.repo.updateJobStage({
    jobId: job.id,
    leaseToken,
    state: "verifying",
    addStagedKeys: [fileKey, sourceKey],
  });

  const nowIso = new Date().toISOString();
  const sha256 = sha256Hex(quarantineBytes);

  const artifact: PdfArtifactRecord = {
    id: payload.artifactId,
    ownerId: job.ownerId,
    chatId: job.chatId,
    title: payload.title,
    mode: "uploaded",
    latestVersion: 1,
    isSigned: inspected.isSigned,
    hasUnsupportedForms: inspected.hasUnsupportedForms,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const version: PdfArtifactVersionRecord = {
    artifactId: payload.artifactId,
    ownerId: job.ownerId,
    chatId: job.chatId,
    version: 1,
    parentVersion: null,
    sourceKey,
    fileKey,
    sha256,
    byteLength: quarantineBytes.byteLength,
    pageCount: inspected.pageCount,
    changeSummary: `Uploaded "${payload.originalFilename}"`,
    jobId: job.id,
    createdAt: nowIso,
  };

  const pageIndex = buildPageIndexRecord({
    ownerId: job.ownerId,
    artifactId: payload.artifactId,
    version: 1,
    inspected,
  });

  await context.repo.commitCreateArtifact({
    jobId: job.id,
    leaseToken,
    artifact,
    version,
    pageIndex,
    result: {
      artifactId: payload.artifactId,
      version: 1,
      pageCount: inspected.pageCount,
      title: payload.title,
      mode: "uploaded",
      sha256,
      isSigned: inspected.isSigned,
      hasUnsupportedForms: inspected.hasUnsupportedForms,
      flaggedScanPages: inspected.flaggedScanPages,
    },
  });
}
