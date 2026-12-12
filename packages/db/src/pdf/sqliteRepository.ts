import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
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

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  return JSON.parse(raw) as T;
}

/**
 * ACID transactional SQLite (WAL) repository sharing durable state across
 * separate Bun processes locally when a MongoDB replica set is not configured,
 * and supporting `:memory:` for deterministic automated acceptance tests.
 */
export class SqlitePdfRepository implements PdfRepository {
  private readonly db: Database;

  constructor(filename = ":memory:") {
    if (filename !== ":memory:") {
      mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
    }
    this.db = new Database(filename, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec("PRAGMA foreign_keys = ON;");
  }

  async ensureIndexes(): Promise<void> {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pdf_artifacts (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        chat_id TEXT NOT NULL,
        title TEXT NOT NULL,
        mode TEXT NOT NULL,
        latest_version INTEGER NOT NULL,
        is_signed INTEGER NOT NULL DEFAULT 0,
        has_unsupported_forms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pdf_artifacts_owner_chat
        ON pdf_artifacts (owner_id, chat_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS pdf_artifact_versions (
        artifact_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        chat_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        parent_version INTEGER,
        source_key TEXT NOT NULL,
        file_key TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        byte_length INTEGER NOT NULL,
        page_count INTEGER NOT NULL,
        change_summary TEXT NOT NULL,
        job_id TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (artifact_id, version)
      );
      CREATE INDEX IF NOT EXISTS idx_pdf_versions_owner_artifact
        ON pdf_artifact_versions (owner_id, artifact_id, version DESC);
      CREATE INDEX IF NOT EXISTS idx_pdf_versions_source_key
        ON pdf_artifact_versions (source_key);
      CREATE INDEX IF NOT EXISTS idx_pdf_versions_file_key
        ON pdf_artifact_versions (file_key);

      CREATE TABLE IF NOT EXISTS pdf_jobs (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        chat_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        payload_hash TEXT NOT NULL,
        operation TEXT NOT NULL,
        input_ref TEXT NOT NULL,
        target_json TEXT,
        state TEXT NOT NULL,
        attempt INTEGER NOT NULL,
        max_attempts INTEGER NOT NULL,
        lease_token TEXT,
        lease_until TEXT,
        next_attempt_at TEXT,
        result_json TEXT,
        error_code TEXT,
        error_message TEXT,
        staged_keys_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (owner_id, chat_id, request_id)
      );
      CREATE INDEX IF NOT EXISTS idx_pdf_jobs_claim
        ON pdf_jobs (state, next_attempt_at, lease_until, created_at);
      CREATE INDEX IF NOT EXISTS idx_pdf_jobs_input_ref
        ON pdf_jobs (input_ref);

      CREATE TABLE IF NOT EXISTS pdf_page_indexes (
        owner_id TEXT NOT NULL,
        artifact_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        parser_version INTEGER NOT NULL,
        page_count INTEGER NOT NULL,
        is_signed INTEGER NOT NULL DEFAULT 0,
        has_unsupported_forms INTEGER NOT NULL DEFAULT 0,
        fields_json TEXT NOT NULL,
        pages_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (owner_id, artifact_id, version, parser_version)
      );
    `);
  }

  async close(): Promise<void> {
    this.db.close();
  }

  private mapArtifact(row: Record<string, unknown>): PdfArtifactRecord {
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      chatId: String(row.chat_id),
      title: String(row.title),
      mode: row.mode as PdfArtifactRecord["mode"],
      latestVersion: Number(row.latest_version),
      isSigned: Boolean(row.is_signed),
      hasUnsupportedForms: Boolean(row.has_unsupported_forms),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapVersion(row: Record<string, unknown>): PdfArtifactVersionRecord {
    return {
      artifactId: String(row.artifact_id),
      ownerId: String(row.owner_id),
      chatId: String(row.chat_id),
      version: Number(row.version),
      parentVersion:
        row.parent_version === null || row.parent_version === undefined
          ? null
          : Number(row.parent_version),
      sourceKey: String(row.source_key),
      fileKey: String(row.file_key),
      sha256: String(row.sha256),
      byteLength: Number(row.byte_length),
      pageCount: Number(row.page_count),
      changeSummary: String(row.change_summary),
      jobId: String(row.job_id),
      createdAt: String(row.created_at),
    };
  }

  private mapJob(row: Record<string, unknown>): PdfJobRecord {
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      chatId: String(row.chat_id),
      requestId: String(row.request_id),
      payloadHash: String(row.payload_hash),
      operation: row.operation as PdfJobRecord["operation"],
      inputRef: String(row.input_ref),
      target: parseJson<PdfJobRecord["target"]>(
        row.target_json as string | null,
      ),
      state: row.state as PdfJobRecord["state"],
      attempt: Number(row.attempt),
      maxAttempts: Number(row.max_attempts),
      leaseToken: (row.lease_token as string | null) ?? null,
      leaseUntil: (row.lease_until as string | null) ?? null,
      nextAttemptAt: (row.next_attempt_at as string | null) ?? null,
      result: parseJson<PdfJobRecord["result"]>(
        row.result_json as string | null,
      ),
      errorCode: (row.error_code as PdfJobRecord["errorCode"]) ?? null,
      errorMessage: (row.error_message as string | null) ?? null,
      stagedKeys:
        parseJson<string[]>(row.staged_keys_json as string | null) ?? [],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapPageIndex(row: Record<string, unknown>): PdfPageIndexRecord {
    return {
      ownerId: String(row.owner_id),
      artifactId: String(row.artifact_id),
      version: Number(row.version),
      parserVersion: Number(row.parser_version),
      pageCount: Number(row.page_count),
      isSigned: Boolean(row.is_signed),
      hasUnsupportedForms: Boolean(row.has_unsupported_forms),
      fields:
        parseJson<PdfPageIndexRecord["fields"]>(
          row.fields_json as string | null,
        ) ?? [],
      pages:
        parseJson<PdfPageIndexRecord["pages"]>(
          row.pages_json as string | null,
        ) ?? [],
      createdAt: String(row.created_at),
    };
  }

  async enqueueJob(input: EnqueuePdfJobInput): Promise<EnqueuePdfJobResult> {
    await this.ensureIndexes();
    const now = new Date().toISOString();
    const stagedKeys = Array.from(
      new Set([...(input.stagedKeys ?? []), input.inputRef]),
    );

    const tx = this.db.transaction(() => {
      const existing = this.db
        .query(
          `SELECT * FROM pdf_jobs WHERE owner_id = ? AND chat_id = ? AND request_id = ?`,
        )
        .get(input.ownerId, input.chatId, input.requestId) as Record<
        string,
        unknown
      > | null;

      if (existing) {
        if (String(existing.payload_hash) !== input.payloadHash) {
          throw new PdfRepositoryConflictError(
            "IDEMPOTENCY_CONFLICT",
            "Request ID was already used with a different PDF command payload.",
          );
        }
        return { job: this.mapJob(existing), deduplicated: true };
      }

      this.db
        .query(
          `INSERT INTO pdf_jobs (
            id, owner_id, chat_id, request_id, payload_hash, operation, input_ref,
            target_json, state, attempt, max_attempts, lease_token, lease_until,
            next_attempt_at, result_json, error_code, error_message,
            staged_keys_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, ?)`,
        )
        .run(
          input.id,
          input.ownerId,
          input.chatId,
          input.requestId,
          input.payloadHash,
          input.operation,
          input.inputRef,
          input.target ? JSON.stringify(input.target) : null,
          input.maxAttempts ?? 3,
          JSON.stringify(stagedKeys),
          now,
          now,
        );

      const inserted = this.db
        .query(`SELECT * FROM pdf_jobs WHERE id = ?`)
        .get(input.id) as Record<string, unknown>;
      return { job: this.mapJob(inserted), deduplicated: false };
    });

    return tx.immediate();
  }

  async claimNextJob(params: ClaimPdfJobParams): Promise<PdfJobRecord | null> {
    await this.ensureIndexes();
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const leaseUntilIso = new Date(now.getTime() + params.leaseMs).toISOString();

    const tx = this.db.transaction(() => {
      const candidate = this.db
        .query(
          `SELECT id FROM pdf_jobs
           WHERE (state = 'queued' AND (next_attempt_at IS NULL OR next_attempt_at <= ?))
              OR (state IN ('reading', 'rendering', 'verifying') AND lease_until IS NOT NULL AND lease_until <= ?)
           ORDER BY created_at ASC
           LIMIT 1`,
        )
        .get(nowIso, nowIso) as { id: string } | null;

      if (!candidate) return null;

      this.db
        .query(
          `UPDATE pdf_jobs
           SET state = 'reading',
               attempt = attempt + 1,
               lease_token = ?,
               lease_until = ?,
               next_attempt_at = NULL,
               updated_at = ?
           WHERE id = ?`,
        )
        .run(params.leaseToken, leaseUntilIso, nowIso, candidate.id);

      const row = this.db
        .query(`SELECT * FROM pdf_jobs WHERE id = ?`)
        .get(candidate.id) as Record<string, unknown> | null;
      return row ? this.mapJob(row) : null;
    });

    return tx.immediate();
  }

  async renewJobLease(params: {
    jobId: string;
    leaseToken: string;
    leaseMs: number;
    now?: Date;
  }): Promise<boolean> {
    const now = params.now ?? new Date();
    const res = this.db
      .query(
        `UPDATE pdf_jobs
         SET lease_until = ?, updated_at = ?
         WHERE id = ? AND lease_token = ? AND state IN ('reading', 'rendering', 'verifying')`,
      )
      .run(
        new Date(now.getTime() + params.leaseMs).toISOString(),
        now.toISOString(),
        params.jobId,
        params.leaseToken,
      );
    return res.changes === 1;
  }

  async updateJobStage(params: {
    jobId: string;
    leaseToken: string;
    state: "reading" | "rendering" | "verifying";
    addStagedKeys?: string[];
  }): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const tx = this.db.transaction(() => {
      const row = this.db
        .query(
          `SELECT staged_keys_json FROM pdf_jobs
           WHERE id = ? AND lease_token = ? AND state IN ('reading', 'rendering', 'verifying')`,
        )
        .get(params.jobId, params.leaseToken) as { staged_keys_json: string } | null;

      if (!row) return false;
      const existingKeys = parseJson<string[]>(row.staged_keys_json) ?? [];
      const merged = Array.from(
        new Set([...existingKeys, ...(params.addStagedKeys ?? [])]),
      );

      const res = this.db
        .query(
          `UPDATE pdf_jobs
           SET state = ?, staged_keys_json = ?, updated_at = ?
           WHERE id = ? AND lease_token = ?`,
        )
        .run(
          params.state,
          JSON.stringify(merged),
          nowIso,
          params.jobId,
          params.leaseToken,
        );
      return res.changes === 1;
    });
    return tx.immediate();
  }

  async commitCreateArtifact(
    params: CommitCreateArtifactParams,
  ): Promise<CommitResult> {
    const nowIso = new Date().toISOString();
    const tx = this.db.transaction((): CommitResult => {
      const job = this.db
        .query(
          `SELECT id FROM pdf_jobs
           WHERE id = ? AND lease_token = ? AND state IN ('reading', 'rendering', 'verifying')`,
        )
        .get(params.jobId, params.leaseToken);
      if (!job) {
        return { ok: false, errorCode: "STALE_LEASE" };
      }

      this.db
        .query(
          `INSERT INTO pdf_artifacts (
            id, owner_id, chat_id, title, mode, latest_version,
            is_signed, has_unsupported_forms, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          params.artifact.id,
          params.artifact.ownerId,
          params.artifact.chatId,
          params.artifact.title,
          params.artifact.mode,
          params.artifact.latestVersion,
          params.artifact.isSigned ? 1 : 0,
          params.artifact.hasUnsupportedForms ? 1 : 0,
          params.artifact.createdAt,
          params.artifact.updatedAt,
        );

      this.db
        .query(
          `INSERT INTO pdf_artifact_versions (
            artifact_id, owner_id, chat_id, version, parent_version,
            source_key, file_key, sha256, byte_length, page_count,
            change_summary, job_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          params.version.artifactId,
          params.version.ownerId,
          params.version.chatId,
          params.version.version,
          params.version.parentVersion,
          params.version.sourceKey,
          params.version.fileKey,
          params.version.sha256,
          params.version.byteLength,
          params.version.pageCount,
          params.version.changeSummary,
          params.version.jobId,
          params.version.createdAt,
        );

      if (params.pageIndex) {
        this.db
          .query(
            `INSERT INTO pdf_page_indexes (
              owner_id, artifact_id, version, parser_version, page_count,
              is_signed, has_unsupported_forms, fields_json, pages_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            params.pageIndex.ownerId,
            params.pageIndex.artifactId,
            params.pageIndex.version,
            params.pageIndex.parserVersion,
            params.pageIndex.pageCount,
            params.pageIndex.isSigned ? 1 : 0,
            params.pageIndex.hasUnsupportedForms ? 1 : 0,
            JSON.stringify(params.pageIndex.fields),
            JSON.stringify(params.pageIndex.pages),
            params.pageIndex.createdAt,
          );
      }

      this.db
        .query(
          `UPDATE pdf_jobs
           SET state = 'ready', lease_token = NULL, lease_until = NULL,
               result_json = ?, error_code = NULL, error_message = NULL,
               updated_at = ?
           WHERE id = ? AND lease_token = ?`,
        )
        .run(
          JSON.stringify(params.result),
          nowIso,
          params.jobId,
          params.leaseToken,
        );

      const updated = this.db
        .query(`SELECT * FROM pdf_jobs WHERE id = ?`)
        .get(params.jobId) as Record<string, unknown>;
      return { ok: true, job: this.mapJob(updated) };
    });

    return tx.immediate();
  }

  async commitNewVersion(
    params: CommitNewVersionParams,
  ): Promise<CommitResult> {
    const nowIso = new Date().toISOString();
    const tx = this.db.transaction((): CommitResult => {
      const job = this.db
        .query(
          `SELECT id FROM pdf_jobs
           WHERE id = ? AND lease_token = ? AND state IN ('reading', 'rendering', 'verifying')`,
        )
        .get(params.jobId, params.leaseToken);
      if (!job) {
        return { ok: false, errorCode: "STALE_LEASE" };
      }

      const existing = this.db
        .query(
          `SELECT latest_version, is_signed, has_unsupported_forms FROM pdf_artifacts
           WHERE id = ? AND owner_id = ? AND chat_id = ?`,
        )
        .get(params.artifactId, params.ownerId, params.chatId) as {
        latest_version: number;
        is_signed: number;
        has_unsupported_forms: number;
      } | null;

      if (!existing) {
        this.db
          .query(
            `UPDATE pdf_jobs
             SET state = 'failed', lease_token = NULL, lease_until = NULL,
                 error_code = 'NOT_FOUND',
                 error_message = 'Target PDF artifact was not found.',
                 updated_at = ?
             WHERE id = ? AND lease_token = ?`,
          )
          .run(nowIso, params.jobId, params.leaseToken);
        return { ok: false, errorCode: "NOT_FOUND" };
      }

      const cas = this.db
        .query(
          `UPDATE pdf_artifacts
           SET latest_version = ?,
               is_signed = ?,
               has_unsupported_forms = ?,
               updated_at = ?
           WHERE id = ? AND owner_id = ? AND chat_id = ? AND latest_version = ?`,
        )
        .run(
          params.version.version,
          params.isSigned !== undefined
            ? params.isSigned
              ? 1
              : 0
            : existing.is_signed,
          params.hasUnsupportedForms !== undefined
            ? params.hasUnsupportedForms
              ? 1
              : 0
            : existing.has_unsupported_forms,
          nowIso,
          params.artifactId,
          params.ownerId,
          params.chatId,
          params.expectedBaseVersion,
        );

      if (cas.changes !== 1) {
        this.db
          .query(
            `UPDATE pdf_jobs
             SET state = 'failed', lease_token = NULL, lease_until = NULL,
                 error_code = 'VERSION_CONFLICT',
                 error_message = 'Another revision was committed before this edit completed.',
                 updated_at = ?
             WHERE id = ? AND lease_token = ?`,
          )
          .run(nowIso, params.jobId, params.leaseToken);
        return { ok: false, errorCode: "VERSION_CONFLICT" };
      }

      this.db
        .query(
          `INSERT INTO pdf_artifact_versions (
            artifact_id, owner_id, chat_id, version, parent_version,
            source_key, file_key, sha256, byte_length, page_count,
            change_summary, job_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          params.version.artifactId,
          params.version.ownerId,
          params.version.chatId,
          params.version.version,
          params.version.parentVersion,
          params.version.sourceKey,
          params.version.fileKey,
          params.version.sha256,
          params.version.byteLength,
          params.version.pageCount,
          params.version.changeSummary,
          params.version.jobId,
          params.version.createdAt,
        );

      if (params.pageIndex) {
        this.db
          .query(
            `INSERT INTO pdf_page_indexes (
              owner_id, artifact_id, version, parser_version, page_count,
              is_signed, has_unsupported_forms, fields_json, pages_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            params.pageIndex.ownerId,
            params.pageIndex.artifactId,
            params.pageIndex.version,
            params.pageIndex.parserVersion,
            params.pageIndex.pageCount,
            params.pageIndex.isSigned ? 1 : 0,
            params.pageIndex.hasUnsupportedForms ? 1 : 0,
            JSON.stringify(params.pageIndex.fields),
            JSON.stringify(params.pageIndex.pages),
            params.pageIndex.createdAt,
          );
      }

      this.db
        .query(
          `UPDATE pdf_jobs
           SET state = 'ready', lease_token = NULL, lease_until = NULL,
               result_json = ?, error_code = NULL, error_message = NULL,
               updated_at = ?
           WHERE id = ? AND lease_token = ?`,
        )
        .run(
          JSON.stringify(params.result),
          nowIso,
          params.jobId,
          params.leaseToken,
        );

      const updated = this.db
        .query(`SELECT * FROM pdf_jobs WHERE id = ?`)
        .get(params.jobId) as Record<string, unknown>;
      return { ok: true, job: this.mapJob(updated) };
    });

    return tx.immediate();
  }

  async completeNoOpJob(params: {
    jobId: string;
    leaseToken: string;
    result: PdfJobRecord["result"];
  }): Promise<CommitResult> {
    const nowIso = new Date().toISOString();
    const res = this.db
      .query(
        `UPDATE pdf_jobs
         SET state = 'ready', lease_token = NULL, lease_until = NULL,
             result_json = ?, error_code = NULL, error_message = NULL,
             updated_at = ?
         WHERE id = ? AND lease_token = ? AND state IN ('reading', 'rendering', 'verifying')`,
      )
      .run(
        JSON.stringify(params.result),
        nowIso,
        params.jobId,
        params.leaseToken,
      );
    if (res.changes !== 1) {
      return { ok: false, errorCode: "STALE_LEASE" };
    }
    const row = this.db
      .query(`SELECT * FROM pdf_jobs WHERE id = ?`)
      .get(params.jobId) as Record<string, unknown>;
    return { ok: true, job: this.mapJob(row) };
  }

  async failOrRetryJob(
    params: FailOrRetryJobParams,
  ): Promise<PdfJobRecord | null> {
    const now = new Date();
    const nowIso = now.toISOString();
    const tx = this.db.transaction(() => {
      const current = this.db
        .query(`SELECT * FROM pdf_jobs WHERE id = ? AND lease_token = ?`)
        .get(params.jobId, params.leaseToken) as Record<string, unknown> | null;
      if (!current) return null;

      const attempt = Number(current.attempt);
      const maxAttempts = Number(current.max_attempts);
      const shouldRetry = params.retryable && attempt < maxAttempts;

      if (shouldRetry) {
        const nextAt = new Date(
          now.getTime() + (params.backoffMs ?? 1_500),
        ).toISOString();
        this.db
          .query(
            `UPDATE pdf_jobs
             SET state = 'queued', lease_token = NULL, lease_until = NULL,
                 next_attempt_at = ?, error_code = ?, error_message = ?,
                 updated_at = ?
             WHERE id = ? AND lease_token = ?`,
          )
          .run(
            nextAt,
            params.errorCode,
            params.errorMessage,
            nowIso,
            params.jobId,
            params.leaseToken,
          );
      } else {
        this.db
          .query(
            `UPDATE pdf_jobs
             SET state = 'failed', lease_token = NULL, lease_until = NULL,
                 next_attempt_at = NULL, error_code = ?, error_message = ?,
                 updated_at = ?
             WHERE id = ? AND lease_token = ?`,
          )
          .run(
            params.errorCode,
            params.errorMessage,
            nowIso,
            params.jobId,
            params.leaseToken,
          );
      }

      const updated = this.db
        .query(`SELECT * FROM pdf_jobs WHERE id = ?`)
        .get(params.jobId) as Record<string, unknown>;
      return this.mapJob(updated);
    });
    return tx.immediate();
  }

  async getJobById(ownerId: string, jobId: string): Promise<PdfJobRecord | null> {
    await this.ensureIndexes();
    const row = this.db
      .query(`SELECT * FROM pdf_jobs WHERE id = ? AND owner_id = ?`)
      .get(jobId, ownerId) as Record<string, unknown> | null;
    return row ? this.mapJob(row) : null;
  }

  async getJobByRequestId(
    ownerId: string,
    chatId: string,
    requestId: string,
  ): Promise<PdfJobRecord | null> {
    await this.ensureIndexes();
    const row = this.db
      .query(
        `SELECT * FROM pdf_jobs WHERE owner_id = ? AND chat_id = ? AND request_id = ?`,
      )
      .get(ownerId, chatId, requestId) as Record<string, unknown> | null;
    return row ? this.mapJob(row) : null;
  }

  async getArtifactById(
    ownerId: string,
    artifactId: string,
  ): Promise<PdfArtifactRecord | null> {
    await this.ensureIndexes();
    const row = this.db
      .query(`SELECT * FROM pdf_artifacts WHERE id = ? AND owner_id = ?`)
      .get(artifactId, ownerId) as Record<string, unknown> | null;
    return row ? this.mapArtifact(row) : null;
  }

  async listArtifactsForChat(
    ownerId: string,
    chatId: string,
    limit = 50,
  ): Promise<PdfArtifactRecord[]> {
    await this.ensureIndexes();
    const rows = this.db
      .query(
        `SELECT * FROM pdf_artifacts
         WHERE owner_id = ? AND chat_id = ?
         ORDER BY updated_at DESC
         LIMIT ?`,
      )
      .all(ownerId, chatId, Math.max(1, Math.min(limit, 100))) as Record<
      string,
      unknown
    >[];
    return rows.map((row) => this.mapArtifact(row));
  }

  async getArtifactVersion(
    ownerId: string,
    artifactId: string,
    version: number,
  ): Promise<PdfArtifactVersionRecord | null> {
    await this.ensureIndexes();
    const row = this.db
      .query(
        `SELECT * FROM pdf_artifact_versions
         WHERE owner_id = ? AND artifact_id = ? AND version = ?`,
      )
      .get(ownerId, artifactId, version) as Record<string, unknown> | null;
    return row ? this.mapVersion(row) : null;
  }

  async listArtifactVersions(
    ownerId: string,
    artifactId: string,
    options?: { beforeVersion?: number; limit?: number },
  ): Promise<{ versions: PdfArtifactVersionRecord[]; nextCursor: number | null }> {
    await this.ensureIndexes();
    const limit = Math.max(1, Math.min(options?.limit ?? 20, 50));
    const rows =
      options?.beforeVersion !== undefined
        ? (this.db
            .query(
              `SELECT * FROM pdf_artifact_versions
               WHERE owner_id = ? AND artifact_id = ? AND version < ?
               ORDER BY version DESC
               LIMIT ?`,
            )
            .all(ownerId, artifactId, options.beforeVersion, limit + 1) as Record<
            string,
            unknown
          >[])
        : (this.db
            .query(
              `SELECT * FROM pdf_artifact_versions
               WHERE owner_id = ? AND artifact_id = ?
               ORDER BY version DESC
               LIMIT ?`,
            )
            .all(ownerId, artifactId, limit + 1) as Record<string, unknown>[]);

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).map((row) => this.mapVersion(row));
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
    await this.ensureIndexes();
    const row = this.db
      .query(
        `SELECT * FROM pdf_page_indexes
         WHERE owner_id = ? AND artifact_id = ? AND version = ? AND parser_version = ?`,
      )
      .get(ownerId, artifactId, version, parserVersion) as Record<
      string,
      unknown
    > | null;
    return row ? this.mapPageIndex(row) : null;
  }

  async listStagedCleanupCandidates(params: {
    olderThanIso: string;
    limit: number;
  }): Promise<StagedCleanupCandidate[]> {
    await this.ensureIndexes();
    const rows = this.db
      .query(
        `SELECT id, staged_keys_json, updated_at FROM pdf_jobs
         WHERE state IN ('ready', 'failed') AND updated_at <= ? AND staged_keys_json != '[]'
         ORDER BY updated_at ASC
         LIMIT ?`,
      )
      .all(params.olderThanIso, params.limit) as Array<{
      id: string;
      staged_keys_json: string;
      updated_at: string;
    }>;

    return rows
      .map((row) => ({
        jobId: row.id,
        keys: parseJson<string[]>(row.staged_keys_json) ?? [],
        updatedAt: row.updated_at,
      }))
      .filter((item) => item.keys.length > 0);
  }

  async isStorageKeyReferenced(key: string): Promise<boolean> {
    const ver = this.db
      .query(
        `SELECT 1 FROM pdf_artifact_versions WHERE source_key = ? OR file_key = ? LIMIT 1`,
      )
      .get(key, key);
    if (ver) return true;

    const activeJob = this.db
      .query(
        `SELECT 1 FROM pdf_jobs
         WHERE input_ref = ? AND state IN ('queued', 'reading', 'rendering', 'verifying')
         LIMIT 1`,
      )
      .get(key);
    return Boolean(activeJob);
  }

  async markStagedKeysCleaned(
    jobId: string,
    cleanedKeys: string[],
  ): Promise<void> {
    if (cleanedKeys.length === 0) return;
    const cleanedSet = new Set(cleanedKeys);
    const tx = this.db.transaction(() => {
      const row = this.db
        .query(`SELECT staged_keys_json FROM pdf_jobs WHERE id = ?`)
        .get(jobId) as { staged_keys_json: string } | null;
      if (!row) return;
      const current = parseJson<string[]>(row.staged_keys_json) ?? [];
      const remaining = current.filter((k) => !cleanedSet.has(k));
      this.db
        .query(`UPDATE pdf_jobs SET staged_keys_json = ? WHERE id = ?`)
        .run(JSON.stringify(remaining), jobId);
    });
    tx.immediate();
  }
}
