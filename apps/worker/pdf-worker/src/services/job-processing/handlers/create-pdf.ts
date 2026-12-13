import {
  assignBlockIds,
  CreatePdfInputSchema,
  GeneratedPdfSourceSchema,
  PDF_TEMPLATE_VERSION,
  PdfValidationError,
  type GeneratedPdfSource,
  type PdfArtifactRecord,
  type PdfArtifactVersionRecord,
  type PdfJobRecord,
} from "@satyaki/types";
import { sha256Hex } from "@satyaki/db/pdf";
import { makeArtifactId, makeBlockId } from "../../../common/ids.js";
import { buildTrustedPdfHtml } from "../../html-generation/html-builder.js";
import { verifyRenderedPdf } from "../../pdf-verification/pdf-verifier.js";
import type { PdfJobHandlerContext } from "../types.js";

export async function handleCreatePdf(
  context: PdfJobHandlerContext,
  job: PdfJobRecord,
  leaseToken: string,
  signal: AbortSignal,
): Promise<void> {
  const rawInput = await context.storage.getJson<unknown>(job.inputRef);
  const parsed = CreatePdfInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PdfValidationError(
      "INVALID_BLOCK_TARGET",
      parsed.error.issues[0]?.message ?? "Invalid create_pdf payload.",
    );
  }

  const input = parsed.data;
  const blocksWithIds = assignBlockIds(input.blocks, makeBlockId);
  const source: GeneratedPdfSource = GeneratedPdfSourceSchema.parse({
    mode: "generated",
    pageSize: input.pageSize,
    template: input.template,
    templateVersion: PDF_TEMPLATE_VERSION,
    blocks: blocksWithIds,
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

  await context.storage.putJson(sourceKey, source);
  const enteredRendering = await context.repo.updateJobStage({
    jobId: job.id,
    leaseToken,
    state: "rendering",
    addStagedKeys: [sourceKey, fileKey],
  });
  if (!enteredRendering) return;

  const built = await buildTrustedPdfHtml({
    title: input.title,
    source,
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
    title: input.title,
    blocks: source.blocks,
    expectedPageCount: input.expectedPageCount,
  });

  await context.storage.putBytes(fileKey, pdfBytes, "application/pdf");

  const nowIso = new Date().toISOString();
  const artifactId = job.target?.artifactId ?? makeArtifactId();
  const sha256 = sha256Hex(pdfBytes);

  const artifact: PdfArtifactRecord = {
    id: artifactId,
    ownerId: job.ownerId,
    chatId: job.chatId,
    title: input.title,
    mode: "generated",
    latestVersion: 1,
    isSigned: false,
    hasUnsupportedForms: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const version: PdfArtifactVersionRecord = {
    artifactId,
    ownerId: job.ownerId,
    chatId: job.chatId,
    version: 1,
    parentVersion: null,
    sourceKey,
    fileKey,
    sha256,
    byteLength: pdfBytes.byteLength,
    pageCount: verified.pageCount,
    changeSummary: input.changeSummary ?? "Created initial PDF (v1)",
    jobId: job.id,
    createdAt: nowIso,
  };

  await context.repo.commitCreateArtifact({
    jobId: job.id,
    leaseToken,
    artifact,
    version,
    result: {
      artifactId,
      version: 1,
      pageCount: verified.pageCount,
      title: input.title,
      mode: "generated",
      sha256,
    },
  });
}
