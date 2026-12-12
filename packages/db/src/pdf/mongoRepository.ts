import { MongoClient, type Collection, type Db } from "mongodb";
import type {
  PdfArtifactRecord,
  PdfArtifactVersionRecord,
  PdfJobRecord,
  PdfPageIndexRecord,
} from "@satyaki/types";
import {
  PdfRepositoryConflictError,
  type ClaimPdfJobParams,
  type CommitCreateArtifactParams,
  type CommitNewVersionParams,
  type CommitResult,
  type EnqueuePdfJobInput,
  type EnqueuePdfJobResult,
  type FailOrRetryJobParams,
  type PdfRepository,
  type StagedCleanupCandidate,
} from "./repository.js";

interface ArtifactDoc extends PdfArtifactRecord {
  _id: string;
}

interface ArtifactVersionDoc extends PdfArtifactVersionRecord {
  _id: string;
}

interface PdfJobDoc extends PdfJobRecord {
  _id: string;
}

interface PdfPageIndexDoc extends PdfPageIndexRecord {
  _id: string;
}

function stripMongoId<T extends { _id: string }>(doc: T): Omit<T, "_id"> {
  const { _id: _ignored, ...rest } = doc;
  void _ignored;
  return rest;
}

export class MongoPdfRepository implements PdfRepository {
  private readonly client: MongoClient;
  private readonly dbName: string;
  private connected = false;
  private indexesEnsured = false;

  constructor(uri: string, dbName = "satyaki_pdf") {
    this.client = new MongoClient(uri, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 5_000,
    });
    this.dbName = dbName;
  }

  private async getDb(): Promise<Db> {
    if (!this.connected) {
      await this.client.connect();
      this.connected = true;
    }
    return this.client.db(this.dbName);
  }

  private async collections(): Promise<{
    artifacts: Collection<ArtifactDoc>;
    versions: Collection<ArtifactVersionDoc>;
    jobs: Collection<PdfJobDoc>;
    pageIndexes: Collection<PdfPageIndexDoc>;
  }> {
    const db = await this.getDb();
    return {
      artifacts: db.collection<ArtifactDoc>("pdf_artifacts"),
      versions: db.collection<ArtifactVersionDoc>("pdf_artifact_versions"),
      jobs: db.collection<PdfJobDoc>("pdf_jobs"),
      pageIndexes: db.collection<PdfPageIndexDoc>("pdf_page_indexes"),
    };
  }

  async ensureIndexes(): Promise<void> {
    if (this.indexesEnsured) return;
    const { artifacts, versions, jobs, pageIndexes } = await this.collections();

    await Promise.all([
      artifacts.createIndex({ ownerId: 1, chatId: 1, updatedAt: -1 }),
      artifacts.createIndex({ ownerId: 1, id: 1 }, { unique: true }),

      versions.createIndex({ artifactId: 1, version: 1 }, { unique: true }),
      versions.createIndex({ jobId: 1 }, { unique: true }),
      versions.createIndex({ ownerId: 1, artifactId: 1, version: -1 }),
      versions.createIndex({ sourceKey: 1 }),
      versions.createIndex({ fileKey: 1 }),

      jobs.createIndex(
        { ownerId: 1, chatId: 1, requestId: 1 },
        { unique: true },
      ),
      jobs.createIndex({ state: 1, nextAttemptAt: 1, createdAt: 1 }),
      jobs.createIndex({ state: 1, leaseUntil: 1 }),
      jobs.createIndex({ ownerId: 1, id: 1 }, { unique: true }),
      jobs.createIndex({ inputRef: 1 }),

      pageIndexes.createIndex(
        { ownerId: 1, artifactId: 1, version: 1, parserVersion: 1 },
        { unique: true },
      ),
    ]);

    this.indexesEnsured = true;
  }

  async close(): Promise<void> {
    if (this.connected) {
      await this.client.close();
      this.connected = false;
    }
  }

  async enqueueJob(input: EnqueuePdfJobInput): Promise<EnqueuePdfJobResult> {
    await this.ensureIndexes();
    const { jobs } = await this.collections();
    const now = new Date().toISOString();
    const doc: PdfJobDoc = {
      _id: input.id,
      id: input.id,
      ownerId: input.ownerId,
      chatId: input.chatId,
      requestId: input.requestId,
      payloadHash: input.payloadHash,
      operation: input.operation,
      inputRef: input.inputRef,
      target: input.target,
      state: "queued",
      attempt: 0,
      maxAttempts: input.maxAttempts ?? 3,
      leaseToken: null,
      leaseUntil: null,
      nextAttemptAt: null,
      result: null,
      errorCode: null,
      errorMessage: null,
      stagedKeys: [...(input.stagedKeys ?? []), input.inputRef],
      createdAt: now,
      updatedAt: now,
    };

    try {
      await jobs.insertOne(doc);
      return { job: stripMongoId(doc), deduplicated: false };
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code === 11000) {
        const existing = await jobs.findOne({
          ownerId: input.ownerId,
          chatId: input.chatId,
          requestId: input.requestId,
        });
        if (!existing) {
          throw error;
        }
        if (existing.payloadHash !== input.payloadHash) {
          throw new PdfRepositoryConflictError(
            "IDEMPOTENCY_CONFLICT",
            "Request ID was already used with a different PDF command payload.",
          );
        }
        return { job: stripMongoId(existing), deduplicated: true };
      }
      throw error;
    }
  }

  async claimNextJob(params: ClaimPdfJobParams): Promise<PdfJobRecord | null> {
    await this.ensureIndexes();
    const { jobs } = await this.collections();
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const leaseUntilIso = new Date(now.getTime() + params.leaseMs).toISOString();

    const claimed = await jobs.findOneAndUpdate(
      {
        $or: [
          {
            state: "queued",
            $or: [
              { nextAttemptAt: null },
              { nextAttemptAt: { $lte: nowIso } },
            ],
          },
          {
            state: { $in: ["reading", "rendering", "verifying"] },
            leaseUntil: { $lte: nowIso },
          },
        ],
      },
      {
        $set: {
          state: "reading",
          leaseToken: params.leaseToken,
          leaseUntil: leaseUntilIso,
          nextAttemptAt: null,
          updatedAt: nowIso,
        },
        $inc: { attempt: 1 },
      },
      {
        sort: { createdAt: 1 },
        returnDocument: "after",
      },
    );

    return claimed ? stripMongoId(claimed) : null;
  }

  async renewJobLease(params: {
    jobId: string;
    leaseToken: string;
    leaseMs: number;
    now?: Date;
  }): Promise<boolean> {
    const { jobs } = await this.collections();
    const now = params.now ?? new Date();
    const res = await jobs.updateOne(
      {
        _id: params.jobId,
        leaseToken: params.leaseToken,
        state: { $in: ["reading", "rendering", "verifying"] },
      },
      {
        $set: {
          leaseUntil: new Date(now.getTime() + params.leaseMs).toISOString(),
          updatedAt: now.toISOString(),
        },
      },
    );
    return res.modifiedCount === 1;
  }

  async updateJobStage(params: {
    jobId: string;
    leaseToken: string;
    state: "reading" | "rendering" | "verifying";
    addStagedKeys?: string[];
  }): Promise<boolean> {
    const { jobs } = await this.collections();
    const nowIso = new Date().toISOString();
    const update: Record<string, unknown> = {
      $set: {
        state: params.state,
        updatedAt: nowIso,
      },
    };
    if (params.addStagedKeys && params.addStagedKeys.length > 0) {
      update.$addToSet = { stagedKeys: { $each: params.addStagedKeys } };
    }
    const res = await jobs.updateOne(
      {
        _id: params.jobId,
        leaseToken: params.leaseToken,
        state: { $in: ["reading", "rendering", "verifying"] },
      },
      update,
    );
    return res.modifiedCount === 1;
  }

  async commitCreateArtifact(
    params: CommitCreateArtifactParams,
  ): Promise<CommitResult> {
    await this.ensureIndexes();
    const { artifacts, versions, jobs, pageIndexes } = await this.collections();
    const session = this.client.startSession();
    let outcome: CommitResult = { ok: false, errorCode: "STALE_LEASE" };

    try {
      await session.withTransaction(async () => {
        const nowIso = new Date().toISOString();
        const job = await jobs.findOne(
          {
            _id: params.jobId,
            leaseToken: params.leaseToken,
            state: { $in: ["reading", "rendering", "verifying"] },
          },
          { session },
        );
        if (!job) {
          outcome = { ok: false, errorCode: "STALE_LEASE" };
          return;
        }

        await artifacts.insertOne(
          { ...params.artifact, _id: params.artifact.id },
          { session },
        );
        await versions.insertOne(
          {
            ...params.version,
            _id: `${params.version.artifactId}:v${params.version.version}`,
          },
          { session },
        );
        if (params.pageIndex) {
          await pageIndexes.insertOne(
            {
              ...params.pageIndex,
              _id: `${params.pageIndex.artifactId}:v${params.pageIndex.version}:p${params.pageIndex.parserVersion}`,
            },
            { session },
          );
        }

        const updatedJob = await jobs.findOneAndUpdate(
          { _id: params.jobId, leaseToken: params.leaseToken },
          {
            $set: {
              state: "ready",
              leaseToken: null,
              leaseUntil: null,
              result: params.result,
              errorCode: null,
              errorMessage: null,
              updatedAt: nowIso,
            },
          },
          { session, returnDocument: "after" },
        );

        outcome = updatedJob
          ? { ok: true, job: stripMongoId(updatedJob) }
          : { ok: false, errorCode: "STALE_LEASE" };
      });
    } finally {
      await session.endSession();
    }

    return outcome;
  }

  async commitNewVersion(
    params: CommitNewVersionParams,
  ): Promise<CommitResult> {
    await this.ensureIndexes();
    const { artifacts, versions, jobs, pageIndexes } = await this.collections();
    const session = this.client.startSession();
    let outcome: CommitResult = { ok: false, errorCode: "STALE_LEASE" };

    try {
      await session.withTransaction(async () => {
        const nowIso = new Date().toISOString();
        const job = await jobs.findOne(
          {
            _id: params.jobId,
            leaseToken: params.leaseToken,
            state: { $in: ["reading", "rendering", "verifying"] },
          },
          { session },
        );
        if (!job) {
          outcome = { ok: false, errorCode: "STALE_LEASE" };
          return;
        }

        const updateFields: Record<string, unknown> = {
          latestVersion: params.version.version,
          updatedAt: nowIso,
        };
        if (params.isSigned !== undefined) {
          updateFields.isSigned = params.isSigned;
        }
        if (params.hasUnsupportedForms !== undefined) {
          updateFields.hasUnsupportedForms = params.hasUnsupportedForms;
        }

        const artifactUpdate = await artifacts.updateOne(
          {
            _id: params.artifactId,
            ownerId: params.ownerId,
            chatId: params.chatId,
            latestVersion: params.expectedBaseVersion,
          },
          { $set: updateFields },
          { session },
        );

        if (artifactUpdate.modifiedCount !== 1) {
          const exists = await artifacts.findOne(
            {
              _id: params.artifactId,
              ownerId: params.ownerId,
              chatId: params.chatId,
            },
            { session },
          );
          const errorCode = exists ? "VERSION_CONFLICT" : "NOT_FOUND";
          await jobs.updateOne(
            { _id: params.jobId, leaseToken: params.leaseToken },
            {
              $set: {
                state: "failed",
                leaseToken: null,
                leaseUntil: null,
                errorCode,
                errorMessage:
                  errorCode === "VERSION_CONFLICT"
                    ? "Another revision was committed before this edit completed."
                    : "Target PDF artifact was not found.",
                updatedAt: nowIso,
              },
            },
            { session },
          );
          outcome = { ok: false, errorCode };
          return;
        }

        await versions.insertOne(
          {
            ...params.version,
            _id: `${params.version.artifactId}:v${params.version.version}`,
          },
          { session },
        );
        if (params.pageIndex) {
          await pageIndexes.insertOne(
            {
              ...params.pageIndex,
              _id: `${params.pageIndex.artifactId}:v${params.pageIndex.version}:p${params.pageIndex.parserVersion}`,
            },
            { session },
          );
        }

        const updatedJob = await jobs.findOneAndUpdate(
          { _id: params.jobId, leaseToken: params.leaseToken },
          {
            $set: {
              state: "ready",
              leaseToken: null,
              leaseUntil: null,
              result: params.result,
              errorCode: null,
              errorMessage: null,
              updatedAt: nowIso,
            },
          },
          { session, returnDocument: "after" },
        );

        outcome = updatedJob
          ? { ok: true, job: stripMongoId(updatedJob) }
          : { ok: false, errorCode: "STALE_LEASE" };
      });
    } finally {
      await session.endSession();
    }

    return outcome;
  }

  async completeNoOpJob(params: {
    jobId: string;
    leaseToken: string;
    result: PdfJobRecord["result"];
  }): Promise<CommitResult> {
    const { jobs } = await this.collections();
    const nowIso = new Date().toISOString();
    const updated = await jobs.findOneAndUpdate(
      {
        _id: params.jobId,
        leaseToken: params.leaseToken,
        state: { $in: ["reading", "rendering", "verifying"] },
      },
      {
        $set: {
          state: "ready",
          leaseToken: null,
          leaseUntil: null,
          result: params.result,
          errorCode: null,
          errorMessage: null,
          updatedAt: nowIso,
        },
      },
      { returnDocument: "after" },
    );
    return updated
      ? { ok: true, job: stripMongoId(updated) }
      : { ok: false, errorCode: "STALE_LEASE" };
  }

  async failOrRetryJob(
    params: FailOrRetryJobParams,
  ): Promise<PdfJobRecord | null> {
    const { jobs } = await this.collections();
    const current = await jobs.findOne({
      _id: params.jobId,
      leaseToken: params.leaseToken,
    });
    if (!current) return null;

    const now = new Date();
    const nowIso = now.toISOString();
    const shouldRetry = params.retryable && current.attempt < current.maxAttempts;

    const updated = await jobs.findOneAndUpdate(
      { _id: params.jobId, leaseToken: params.leaseToken },
      {
        $set: shouldRetry
          ? {
              state: "queued",
              leaseToken: null,
              leaseUntil: null,
              nextAttemptAt: new Date(
                now.getTime() + (params.backoffMs ?? 1_500),
              ).toISOString(),
              errorCode: params.errorCode,
              errorMessage: params.errorMessage,
              updatedAt: nowIso,
            }
          : {
              state: "failed",
              leaseToken: null,
              leaseUntil: null,
              nextAttemptAt: null,
              errorCode: params.errorCode,
              errorMessage: params.errorMessage,
              updatedAt: nowIso,
            },
      },
      { returnDocument: "after" },
    );

    return updated ? stripMongoId(updated) : null;
  }

  async getJobById(ownerId: string, jobId: string): Promise<PdfJobRecord | null> {
    const { jobs } = await this.collections();
    const doc = await jobs.findOne({ _id: jobId, ownerId });
    return doc ? stripMongoId(doc) : null;
  }

  async getJobByRequestId(
    ownerId: string,
    chatId: string,
    requestId: string,
  ): Promise<PdfJobRecord | null> {
    const { jobs } = await this.collections();
    const doc = await jobs.findOne({ ownerId, chatId, requestId });
    return doc ? stripMongoId(doc) : null;
  }

  async getArtifactById(
    ownerId: string,
    artifactId: string,
  ): Promise<PdfArtifactRecord | null> {
    const { artifacts } = await this.collections();
    const doc = await artifacts.findOne({ _id: artifactId, ownerId });
    return doc ? stripMongoId(doc) : null;
  }

  async listArtifactsForChat(
    ownerId: string,
    chatId: string,
    limit = 50,
  ): Promise<PdfArtifactRecord[]> {
    const { artifacts } = await this.collections();
    const docs = await artifacts
      .find({ ownerId, chatId })
      .sort({ updatedAt: -1 })
      .limit(Math.max(1, Math.min(limit, 100)))
      .toArray();
    return docs.map(stripMongoId);
  }

  async getArtifactVersion(
    ownerId: string,
    artifactId: string,
    version: number,
  ): Promise<PdfArtifactVersionRecord | null> {
    const { versions } = await this.collections();
    const doc = await versions.findOne({ ownerId, artifactId, version });
    return doc ? stripMongoId(doc) : null;
  }

  async listArtifactVersions(
    ownerId: string,
    artifactId: string,
    options?: { beforeVersion?: number; limit?: number },
  ): Promise<{ versions: PdfArtifactVersionRecord[]; nextCursor: number | null }> {
    const { versions } = await this.collections();
    const limit = Math.max(1, Math.min(options?.limit ?? 20, 50));
    const filter: Record<string, unknown> = { ownerId, artifactId };
    if (options?.beforeVersion !== undefined) {
      filter.version = { $lt: options.beforeVersion };
    }
    const docs = await versions
      .find(filter)
      .sort({ version: -1 })
      .limit(limit + 1)
      .toArray();
    const hasMore = docs.length > limit;
    const page = docs.slice(0, limit).map(stripMongoId);
    const last = page[page.length - 1];
    return {
      versions: page,
      nextCursor: hasMore && last ? last.version : null,
    };
  }

  async getPageIndex(
    ownerId: string,
    artifactId: string,
    version: number,
    parserVersion: number,
  ): Promise<PdfPageIndexRecord | null> {
    const { pageIndexes } = await this.collections();
    const doc = await pageIndexes.findOne({
      ownerId,
      artifactId,
      version,
      parserVersion,
    });
    return doc ? stripMongoId(doc) : null;
  }

  async listStagedCleanupCandidates(params: {
    olderThanIso: string;
    limit: number;
  }): Promise<StagedCleanupCandidate[]> {
    const { jobs } = await this.collections();
    const docs = await jobs
      .find({
        state: { $in: ["ready", "failed"] },
        updatedAt: { $lte: params.olderThanIso },
        "stagedKeys.0": { $exists: true },
      })
      .sort({ updatedAt: 1 })
      .limit(params.limit)
      .toArray();

    return docs.map((doc) => ({
      jobId: doc.id,
      keys: [...doc.stagedKeys],
      updatedAt: doc.updatedAt,
    }));
  }

  async isStorageKeyReferenced(key: string): Promise<boolean> {
    const { versions, jobs } = await this.collections();
    const verRef = await versions.findOne(
      { $or: [{ sourceKey: key }, { fileKey: key }] },
      { projection: { _id: 1 } },
    );
    if (verRef) return true;

    const activeJobRef = await jobs.findOne(
      {
        inputRef: key,
        state: { $in: ["queued", "reading", "rendering", "verifying"] },
      },
      { projection: { _id: 1 } },
    );
    return Boolean(activeJobRef);
  }

  async markStagedKeysCleaned(
    jobId: string,
    cleanedKeys: string[],
  ): Promise<void> {
    if (cleanedKeys.length === 0) return;
    const { jobs } = await this.collections();
    await jobs.updateOne(
      { _id: jobId },
      { $pullAll: { stagedKeys: cleanedKeys } },
    );
  }
}
