import { randomBytes } from "node:crypto";
import {
  applyPdfPatchOperations,
  assignBlockIds,
  CreatePdfInputSchema,
  EditUploadedPdfInputSchema,
  GeneratedPdfSourceSchema,
  PatchPdfInputSchema,
  PDF_TEMPLATE_VERSION,
  PdfValidationError,
  type GeneratedPdfSource,
  type PdfArtifactRecord,
  type PdfArtifactVersionRecord,
  type PdfErrorCode,
  type PdfJobRecord,
  type UploadedPdfSource,
} from "@satyaki/types";
import {
  sha256Hex,
  type PdfRepository,
  type PdfStorageAdapter,
} from "@satyaki/db/pdf";
import { PdfRenderError, type PdfRenderer } from "./gotenbergClient.js";
import { buildTrustedPdfHtml } from "./htmlBuilder.js";
import { PdfVerificationError, verifyRenderedPdf } from "./pdfVerifier.js";
import { applyUploadedPdfEdits, PdfUploadEditError } from "./uploadEditor.js";
import {
  buildPageIndexRecord,
  inspectUploadedPdf,
  PdfUploadInspectionError,
} from "./uploadInspector.js";

export interface UploadInspectInputPayload {
  artifactId: string;
  title: string;
  quarantineFileKey: string;
  originalFilename: string;
}

export interface PdfWorkerOptions {
  repo: PdfRepository;
  storage: PdfStorageAdapter;
  renderer: PdfRenderer;
  concurrency?: number;
  leaseMs?: number;
  heartbeatMs?: number;
  pollIntervalMs?: number;
  graceCleanupMs?: number;
  renderTimeoutMs?: number;
}

function makeBlockId(): string {
  return `blk_${randomBytes(6).toString("hex")}`;
}

function makeArtifactId(): string {
  return `pdf_${randomBytes(9).toString("hex")}`;
}

function computeBackoffMs(attempt: number): number {
  const base = Math.min(30_000, 1_000 * Math.pow(2, Math.max(0, attempt - 1)));
  const jitter = Math.floor(Math.random() * 500);
  return base + jitter;
}

function classifyError(error: unknown): {
  code: PdfErrorCode;
  message: string;
  retryable: boolean;
} {
  if (error instanceof PdfRenderError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
    };
  }
  if (
    error instanceof PdfValidationError ||
    error instanceof PdfVerificationError ||
    error instanceof PdfUploadInspectionError ||
    error instanceof PdfUploadEditError
  ) {
    return {
      code: error.code,
      message: error.message,
      retryable: false,
    };
  }
  return {
    code: "INTERNAL_ERROR",
    message: "PDF processing failed due to an unexpected worker error.",
    retryable: false,
  };
}

export class PdfWorker {
  private readonly repo: PdfRepository;
  private readonly storage: PdfStorageAdapter;
  private readonly renderer: PdfRenderer;
  private readonly concurrency: number;
  private readonly leaseMs: number;
  private readonly heartbeatMs: number;
  private readonly pollIntervalMs: number;
  private readonly graceCleanupMs: number;
  private readonly renderTimeoutMs: number;

  private running = false;
  private inFlight = 0;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private readonly activeAbortControllers = new Set<AbortController>();
  private readonly activePromises = new Set<Promise<void>>();

  constructor(options: PdfWorkerOptions) {
    this.repo = options.repo;
    this.storage = options.storage;
    this.renderer = options.renderer;
    this.concurrency = Math.max(1, options.concurrency ?? 2);
    this.leaseMs = Math.max(5_000, options.leaseMs ?? 30_000);
    this.heartbeatMs = Math.max(
      2_000,
      options.heartbeatMs ?? Math.floor(this.leaseMs / 3),
    );
    this.pollIntervalMs = Math.max(100, options.pollIntervalMs ?? 500);
    this.graceCleanupMs = Math.max(0, options.graceCleanupMs ?? 60_000);
    this.renderTimeoutMs = Math.max(1_000, options.renderTimeoutMs ?? 30_000);
  }

  async start(): Promise<void> {
    if (this.running) return;
    await this.repo.ensureIndexes();
    this.running = true;

    const cleanupIntervalMs = Math.max(15_000, Math.min(this.graceCleanupMs, 120_000));
    this.cleanupTimer = setInterval(() => {
      void this.runStagedCleanup().catch(() => {
        // Non-fatal cleanup sweep error
      });
    }, cleanupIntervalMs);

    this.schedulePoll(0);
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    for (const ac of this.activeAbortControllers) {
      ac.abort();
    }
    await Promise.allSettled([...this.activePromises]);
  }

  private schedulePoll(delayMs: number): void {
    if (!this.running || this.pollTimer) return;
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      void this.tick();
    }, delayMs);
  }

  private async tick(): Promise<void> {
    if (!this.running) return;
    let claimedAny = false;

    while (this.running && this.inFlight < this.concurrency) {
      const leaseToken = `lease_${randomBytes(12).toString("hex")}`;
      const job = await this.repo.claimNextJob({
        leaseToken,
        leaseMs: this.leaseMs,
      });
      if (!job) break;
      claimedAny = true;
      this.inFlight += 1;

      const task = this.executeClaimedJob(job, leaseToken).finally(() => {
        this.inFlight -= 1;
        this.activePromises.delete(task);
        if (this.running) {
          this.schedulePoll(0);
        }
      });
      this.activePromises.add(task);
    }

    if (this.running) {
      this.schedulePoll(claimedAny ? 50 : this.pollIntervalMs);
    }
  }

  /**
   * Claims and executes a single job deterministically. Useful for tests and CLI runners.
   */
  async processNextJob(now?: Date): Promise<PdfJobRecord | null> {
    await this.repo.ensureIndexes();
    const leaseToken = `lease_${randomBytes(12).toString("hex")}`;
    const job = await this.repo.claimNextJob({
      leaseToken,
      leaseMs: this.leaseMs,
      now,
    });
    if (!job) return null;
    await this.executeClaimedJob(job, leaseToken);
    return this.repo.getJobById(job.ownerId, job.id);
  }

  /**
   * Deletes unreferenced staged objects older than the grace window after
   * rechecking references in ArtifactVersion and active PdfJob records.
   */
  async runStagedCleanup(now = new Date()): Promise<number> {
    const olderThanIso = new Date(
      now.getTime() - this.graceCleanupMs,
    ).toISOString();
    const candidates = await this.repo.listStagedCleanupCandidates({
      olderThanIso,
      limit: 50,
    });
    let deletedCount = 0;

    for (const candidate of candidates) {
      const cleanedKeys: string[] = [];
      for (const key of candidate.keys) {
        const referenced = await this.repo.isStorageKeyReferenced(key);
        if (referenced) {
          cleanedKeys.push(key);
          continue;
        }
        await this.storage.delete(key);
        deletedCount += 1;
        cleanedKeys.push(key);
      }
      await this.repo.markStagedKeysCleaned(candidate.jobId, cleanedKeys);
    }

    return deletedCount;
  }

  private async executeClaimedJob(
    job: PdfJobRecord,
    leaseToken: string,
  ): Promise<void> {
    const controller = new AbortController();
    this.activeAbortControllers.add(controller);

    const heartbeat = setInterval(() => {
      void this.repo
        .renewJobLease({
          jobId: job.id,
          leaseToken,
          leaseMs: this.leaseMs,
        })
        .then((ok) => {
          if (!ok) {
            controller.abort();
          }
        })
        .catch(() => {
          // Heartbeat error will be caught at next renewal or commit
        });
    }, this.heartbeatMs);

    try {
      switch (job.operation) {
        case "create_pdf":
          await this.handleCreatePdf(job, leaseToken, controller.signal);
          break;
        case "patch_pdf":
          await this.handlePatchPdf(job, leaseToken, controller.signal);
          break;
        case "upload_inspect":
          await this.handleUploadInspect(job, leaseToken);
          break;
        case "edit_uploaded_pdf":
          await this.handleEditUploadedPdf(job, leaseToken);
          break;
      }
    } catch (error) {
      const classified = classifyError(error);
      await this.repo.failOrRetryJob({
        jobId: job.id,
        leaseToken,
        errorCode: classified.code,
        errorMessage: classified.message,
        retryable: classified.retryable,
        backoffMs: computeBackoffMs(job.attempt),
      });
    } finally {
      clearInterval(heartbeat);
      this.activeAbortControllers.delete(controller);
    }
  }

  private async handleCreatePdf(
    job: PdfJobRecord,
    leaseToken: string,
    signal: AbortSignal,
  ): Promise<void> {
    const rawInput = await this.storage.getJson<unknown>(job.inputRef);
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

    const sourceKey = this.storage.generateAttemptStagedKey({
      jobId: job.id,
      attempt: job.attempt,
      kind: "source",
      ext: "json",
    });
    const fileKey = this.storage.generateAttemptStagedKey({
      jobId: job.id,
      attempt: job.attempt,
      kind: "pdf",
      ext: "pdf",
    });

    await this.storage.putJson(sourceKey, source);
    const enteredRendering = await this.repo.updateJobStage({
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
    const pdfBytes = await this.renderer.renderHtmlToPdf({
      html: built.html,
      assets: built.assets,
      timeoutMs: this.renderTimeoutMs,
      signal,
    });

    const enteredVerifying = await this.repo.updateJobStage({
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

    await this.storage.putBytes(fileKey, pdfBytes, "application/pdf");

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

    await this.repo.commitCreateArtifact({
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

  private async handlePatchPdf(
    job: PdfJobRecord,
    leaseToken: string,
    signal: AbortSignal,
  ): Promise<void> {
    const rawInput = await this.storage.getJson<unknown>(job.inputRef);
    const parsed = PatchPdfInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PdfValidationError(
        "INVALID_BLOCK_TARGET",
        parsed.error.issues[0]?.message ?? "Invalid patch_pdf payload.",
      );
    }

    const input = parsed.data;
    const artifact = await this.repo.getArtifactById(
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

    const baseVer = await this.repo.getArtifactVersion(
      job.ownerId,
      artifact.id,
      input.target.baseVersion,
    );
    if (!baseVer) {
      throw new PdfValidationError("NOT_FOUND", "Base PDF version not found.");
    }

    const baseSourceRaw = await this.storage.getJson<unknown>(baseVer.sourceKey);
    const baseSource = GeneratedPdfSourceSchema.parse(baseSourceRaw);

    const applied = applyPdfPatchOperations(
      baseSource.blocks,
      input.operations,
      makeBlockId,
    );

    if (!applied.changed) {
      await this.repo.completeNoOpJob({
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

    const sourceKey = this.storage.generateAttemptStagedKey({
      jobId: job.id,
      attempt: job.attempt,
      kind: "source",
      ext: "json",
    });
    const fileKey = this.storage.generateAttemptStagedKey({
      jobId: job.id,
      attempt: job.attempt,
      kind: "pdf",
      ext: "pdf",
    });

    await this.storage.putJson(sourceKey, nextSource);
    const enteredRendering = await this.repo.updateJobStage({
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
    const pdfBytes = await this.renderer.renderHtmlToPdf({
      html: built.html,
      assets: built.assets,
      timeoutMs: this.renderTimeoutMs,
      signal,
    });

    const enteredVerifying = await this.repo.updateJobStage({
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

    await this.storage.putBytes(fileKey, pdfBytes, "application/pdf");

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

    await this.repo.commitNewVersion({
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

  private async handleUploadInspect(
    job: PdfJobRecord,
    leaseToken: string,
  ): Promise<void> {
    const payload = await this.storage.getJson<UploadInspectInputPayload>(
      job.inputRef,
    );
    const quarantineBytes = await this.storage.getBytes(
      payload.quarantineFileKey,
    );

    const enteredVerifying = await this.repo.updateJobStage({
      jobId: job.id,
      leaseToken,
      state: "verifying",
      addStagedKeys: [payload.quarantineFileKey],
    });
    if (!enteredVerifying) return;

    const inspected = await inspectUploadedPdf(quarantineBytes);

    const fileKey = this.storage.generateAttemptStagedKey({
      jobId: job.id,
      attempt: job.attempt,
      kind: "upload",
      ext: "pdf",
    });
    const sourceKey = this.storage.generateAttemptStagedKey({
      jobId: job.id,
      attempt: job.attempt,
      kind: "source",
      ext: "json",
    });

    const uploadSource: UploadedPdfSource = {
      mode: "uploaded",
      originalFileKey: fileKey,
    };

    await this.storage.putBytes(fileKey, quarantineBytes, "application/pdf");
    await this.storage.putJson(sourceKey, uploadSource);

    await this.repo.updateJobStage({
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

    await this.repo.commitCreateArtifact({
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

  private async handleEditUploadedPdf(
    job: PdfJobRecord,
    leaseToken: string,
  ): Promise<void> {
    const rawInput = await this.storage.getJson<unknown>(job.inputRef);
    const parsed = EditUploadedPdfInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PdfValidationError(
        "INVALID_FIELD",
        parsed.error.issues[0]?.message ?? "Invalid edit_uploaded_pdf payload.",
      );
    }

    const input = parsed.data;
    const artifact = await this.repo.getArtifactById(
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

    const baseVer = await this.repo.getArtifactVersion(
      job.ownerId,
      artifact.id,
      input.target.baseVersion,
    );
    if (!baseVer) {
      throw new PdfValidationError("NOT_FOUND", "Base PDF version not found.");
    }

    const sourceBytes = await this.storage.getBytes(baseVer.fileKey);
    const fileKey = this.storage.generateAttemptStagedKey({
      jobId: job.id,
      attempt: job.attempt,
      kind: "pdf",
      ext: "pdf",
    });

    const enteredRendering = await this.repo.updateJobStage({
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

    const enteredVerifying = await this.repo.updateJobStage({
      jobId: job.id,
      leaseToken,
      state: "verifying",
    });
    if (!enteredVerifying) return;

    await this.storage.putBytes(fileKey, edited.pdfBytes, "application/pdf");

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

    await this.repo.commitNewVersion({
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
}
