import { randomBytes } from "node:crypto";
import type { PdfRepository, PdfStorageAdapter } from "@satyaki/db/pdf";
import type { PdfJobRecord } from "@satyaki/types";
import { classifyPdfJobError } from "../../common/errors/classify-job-error.js";
import { computeBackoffMs } from "../../common/retry.js";
import type { PdfRenderer } from "../../common/types/rendering.js";
import { handleCreatePdf } from "./handlers/create-pdf.js";
import { handlePatchPdf } from "./handlers/patch-pdf.js";
import { handleUploadInspect } from "./handlers/inspect-upload.js";
import { handleEditUploadedPdf } from "./handlers/edit-upload.js";
import type { PdfJobHandlerContext, PdfWorkerOptions } from "./types.js";

export type { PdfWorkerOptions, UploadInspectInputPayload } from "./types.js";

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
  private readonly jobHandlerContext: PdfJobHandlerContext;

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
    this.jobHandlerContext = {
      repo: this.repo,
      storage: this.storage,
      renderer: this.renderer,
      renderTimeoutMs: this.renderTimeoutMs,
    };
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
          await handleCreatePdf(this.jobHandlerContext, job, leaseToken, controller.signal);
          break;
        case "patch_pdf":
          await handlePatchPdf(this.jobHandlerContext, job, leaseToken, controller.signal);
          break;
        case "upload_inspect":
          await handleUploadInspect(this.jobHandlerContext, job, leaseToken);
          break;
        case "edit_uploaded_pdf":
          await handleEditUploadedPdf(this.jobHandlerContext, job, leaseToken);
          break;
      }
    } catch (error) {
      const classified = classifyPdfJobError(error);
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
}