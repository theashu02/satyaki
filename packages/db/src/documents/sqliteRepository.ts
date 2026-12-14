import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type {
  AgentArtifactType,
  ArtifactDocument,
  ArtifactRevision,
  PdfDocumentStatus,
} from "@satyaki/types";
import {
  assertValidRevisionVersion,
  clampListLimit,
  DocumentRepositoryError,
  makeDocumentId,
  makeRevisionId,
  normalizeRequiredText,
  type CreateArtifactDocumentInput,
  type DocumentQueryOptions,
  type DocumentRepository,
  type ListDocumentsOptions,
  type ListRevisionsOptions,
  type SaveNewRevisionInput,
} from "./repository.js";

function parseStringArray(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw) return [];
  const parsed = JSON.parse(raw) as unknown;
  return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
}

function isSqliteUniqueError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; message?: unknown };
  if (err.code === "SQLITE_CONSTRAINT_UNIQUE") return true;
  return (
    typeof err.message === "string" &&
    err.message.toUpperCase().includes("UNIQUE CONSTRAINT FAILED")
  );
}

export class SqliteDocumentRepository implements DocumentRepository {
  private readonly db: Database;
  private initialized = false;

  constructor(filename = ":memory:") {
    if (filename !== ":memory:") {
      mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
    }
    this.db = new Database(filename, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec("PRAGMA foreign_keys = ON;");
  }

  private ensureInitialized(): void {
    if (this.initialized) return;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS artifact_documents (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        template_id TEXT NOT NULL,
        current_version INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_artifact_documents_user_conversation
        ON artifact_documents (user_id, conversation_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_artifact_documents_conversation
        ON artifact_documents (conversation_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS artifact_revisions (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES artifact_documents(id) ON DELETE CASCADE,
        version INTEGER NOT NULL,
        source_code TEXT NOT NULL,
        pdf_storage_path TEXT,
        prompt_summary TEXT NOT NULL,
        compile_warnings_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        UNIQUE (document_id, version)
      );
      CREATE INDEX IF NOT EXISTS idx_artifact_revisions_doc_version
        ON artifact_revisions (document_id, version DESC);
    `);
    this.initialized = true;
  }

  async ensureIndexes(): Promise<void> {
    this.ensureInitialized();
  }

  async close(): Promise<void> {
    this.db.close();
  }

  private mapDocument(row: Record<string, unknown>): ArtifactDocument {
    return {
      id: String(row.id),
      conversationId: String(row.conversation_id),
      userId: String(row.user_id),
      type: String(row.type) as AgentArtifactType,
      title: String(row.title),
      templateId: String(row.template_id),
      currentVersion: Number(row.current_version),
      status: String(row.status) as PdfDocumentStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapRevision(row: Record<string, unknown>): ArtifactRevision {
    return {
      id: String(row.id),
      documentId: String(row.document_id),
      version: Number(row.version),
      sourceCode: String(row.source_code),
      pdfStoragePath:
        row.pdf_storage_path === null || row.pdf_storage_path === undefined
          ? null
          : String(row.pdf_storage_path),
      promptSummary: String(row.prompt_summary),
      compileWarnings: parseStringArray(row.compile_warnings_json),
      createdAt: String(row.created_at),
    };
  }

  private hasDocumentAccess(
    documentId: string,
    options?: DocumentQueryOptions,
  ): boolean {
    if (!options?.userId) return true;
    const row = this.db
      .query(`SELECT 1 FROM artifact_documents WHERE id = ? AND user_id = ?`)
      .get(documentId, options.userId);
    return Boolean(row);
  }

  async createArtifactDocument(
    input: CreateArtifactDocumentInput,
  ): Promise<ArtifactDocument> {
    this.ensureInitialized();
    const id = input.id
      ? normalizeRequiredText(input.id, "id")
      : makeDocumentId();
    const conversationId = normalizeRequiredText(
      input.conversationId,
      "conversationId",
    );
    const userId = normalizeRequiredText(input.userId, "userId");
    const title = normalizeRequiredText(input.title, "title");
    const templateId = normalizeRequiredText(input.templateId, "templateId");
    const type: AgentArtifactType = input.type ?? "pdf";
    const status: PdfDocumentStatus = input.status ?? "draft";
    const initialVersion = input.initialRevision ? 1 : 0;
    const nowIso = new Date().toISOString();

    const tx = this.db.transaction(() => {
      try {
        this.db
          .query(
            `INSERT INTO artifact_documents (
              id, conversation_id, user_id, type, title, template_id,
              current_version, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            id,
            conversationId,
            userId,
            type,
            title,
            templateId,
            initialVersion,
            status,
            nowIso,
            nowIso,
          );
      } catch (error) {
        if (isSqliteUniqueError(error)) {
          throw new DocumentRepositoryError(
            "DOCUMENT_ALREADY_EXISTS",
            `Document "${id}" already exists.`,
          );
        }
        throw error;
      }

      if (input.initialRevision) {
        const revId = input.initialRevision.id
          ? normalizeRequiredText(input.initialRevision.id, "initialRevision.id")
          : makeRevisionId();
        this.db
          .query(
            `INSERT INTO artifact_revisions (
              id, document_id, version, source_code, pdf_storage_path,
              prompt_summary, compile_warnings_json, created_at
            ) VALUES (?, ?, 1, ?, ?, ?, ?, ?)`,
          )
          .run(
            revId,
            id,
            input.initialRevision.sourceCode,
            input.initialRevision.pdfStoragePath ?? null,
            input.initialRevision.promptSummary,
            JSON.stringify(input.initialRevision.compileWarnings ?? []),
            nowIso,
          );
      }

      const row = this.db
        .query(`SELECT * FROM artifact_documents WHERE id = ?`)
        .get(id) as Record<string, unknown>;
      return this.mapDocument(row);
    });

    return tx.immediate();
  }

  async getArtifactDocumentById(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null> {
    this.ensureInitialized();
    const row = options?.userId
      ? (this.db
          .query(`SELECT * FROM artifact_documents WHERE id = ? AND user_id = ?`)
          .get(documentId, options.userId) as Record<string, unknown> | null)
      : (this.db
          .query(`SELECT * FROM artifact_documents WHERE id = ?`)
          .get(documentId) as Record<string, unknown> | null);
    return row ? this.mapDocument(row) : null;
  }

  async listArtifactDocumentsByConversation(
    conversationId: string,
    options?: ListDocumentsOptions,
  ): Promise<ArtifactDocument[]> {
    this.ensureInitialized();
    const limit = clampListLimit(options?.limit);
    const clauses = ["conversation_id = ?"];
    const params: Array<string | number> = [conversationId];

    if (options?.userId) {
      clauses.push("user_id = ?");
      params.push(options.userId);
    }
    if (options?.type) {
      clauses.push("type = ?");
      params.push(options.type);
    }
    params.push(limit);

    const rows = this.db
      .query(
        `SELECT * FROM artifact_documents
         WHERE ${clauses.join(" AND ")}
         ORDER BY updated_at DESC
         LIMIT ?`,
      )
      .all(...params) as Record<string, unknown>[];

    return rows.map((row) => this.mapDocument(row));
  }

  async updateArtifactDocumentStatus(
    documentId: string,
    status: PdfDocumentStatus,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null> {
    this.ensureInitialized();
    const nowIso = new Date().toISOString();
    const res = options?.userId
      ? this.db
          .query(
            `UPDATE artifact_documents
             SET status = ?, updated_at = ?
             WHERE id = ? AND user_id = ?`,
          )
          .run(status, nowIso, documentId, options.userId)
      : this.db
          .query(
            `UPDATE artifact_documents
             SET status = ?, updated_at = ?
             WHERE id = ?`,
          )
          .run(status, nowIso, documentId);

    if (res.changes !== 1) return null;
    return this.getArtifactDocumentById(documentId, options);
  }

  async getLatestRevision(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null> {
    this.ensureInitialized();
    if (!this.hasDocumentAccess(documentId, options)) {
      return null;
    }
    const row = this.db
      .query(
        `SELECT * FROM artifact_revisions
         WHERE document_id = ?
         ORDER BY version DESC
         LIMIT 1`,
      )
      .get(documentId) as Record<string, unknown> | null;
    return row ? this.mapRevision(row) : null;
  }

  async listRevisions(
    documentId: string,
    options?: ListRevisionsOptions,
  ): Promise<ArtifactRevision[]> {
    this.ensureInitialized();
    if (!this.hasDocumentAccess(documentId, options)) {
      return [];
    }
    const limit = clampListLimit(options?.limit);
    const direction = options?.order === "asc" ? "ASC" : "DESC";
    const clauses = ["document_id = ?"];
    const params: Array<string | number> = [documentId];

    if (options?.beforeVersion !== undefined) {
      clauses.push("version < ?");
      params.push(options.beforeVersion);
    }
    params.push(limit);

    const rows = this.db
      .query(
        `SELECT * FROM artifact_revisions
         WHERE ${clauses.join(" AND ")}
         ORDER BY version ${direction}
         LIMIT ?`,
      )
      .all(...params) as Record<string, unknown>[];

    return rows.map((row) => this.mapRevision(row));
  }

  async getRevisionByVersion(
    documentId: string,
    version: number,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null> {
    this.ensureInitialized();
    if (!Number.isInteger(version) || version < 1) {
      return null;
    }
    if (!this.hasDocumentAccess(documentId, options)) {
      return null;
    }
    const row = this.db
      .query(
        `SELECT * FROM artifact_revisions
         WHERE document_id = ? AND version = ?`,
      )
      .get(documentId, version) as Record<string, unknown> | null;
    return row ? this.mapRevision(row) : null;
  }

  async saveNewRevision(input: SaveNewRevisionInput): Promise<ArtifactRevision> {
    this.ensureInitialized();
    const documentId = normalizeRequiredText(input.documentId, "documentId");
    const revId = input.id
      ? normalizeRequiredText(input.id, "id")
      : makeRevisionId();
    if (input.version !== undefined) {
      assertValidRevisionVersion(input.version);
    }
    const nowIso = new Date().toISOString();
    const compileWarnings = [...(input.compileWarnings ?? [])];

    const tx = this.db.transaction(() => {
      const docRow = input.userId
        ? (this.db
            .query(`SELECT * FROM artifact_documents WHERE id = ? AND user_id = ?`)
            .get(documentId, input.userId) as Record<string, unknown> | null)
        : (this.db
            .query(`SELECT * FROM artifact_documents WHERE id = ?`)
            .get(documentId) as Record<string, unknown> | null);

      if (!docRow) {
        throw new DocumentRepositoryError(
          "NOT_FOUND",
          `Document "${documentId}" was not found.`,
        );
      }

      const currentVersion = Number(docRow.current_version);
      if (
        input.expectedVersion !== undefined &&
        currentVersion !== input.expectedVersion
      ) {
        throw new DocumentRepositoryError(
          "VERSION_CONFLICT",
          `Expected document version ${input.expectedVersion}, found ${currentVersion}.`,
        );
      }

      let targetVersion = input.version;
      if (targetVersion === undefined) {
        const maxRow = this.db
          .query(
            `SELECT COALESCE(MAX(version), 0) AS max_ver
             FROM artifact_revisions
             WHERE document_id = ?`,
          )
          .get(documentId) as { max_ver: number };
        targetVersion = Math.max(currentVersion, Number(maxRow.max_ver)) + 1;
      }

      try {
        this.db
          .query(
            `INSERT INTO artifact_revisions (
              id, document_id, version, source_code, pdf_storage_path,
              prompt_summary, compile_warnings_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            revId,
            documentId,
            targetVersion,
            input.sourceCode,
            input.pdfStoragePath ?? null,
            input.promptSummary,
            JSON.stringify(compileWarnings),
            nowIso,
          );
      } catch (error) {
        if (isSqliteUniqueError(error)) {
          throw new DocumentRepositoryError(
            "VERSION_CONFLICT",
            `Revision v${targetVersion} already exists for document "${documentId}".`,
          );
        }
        throw error;
      }

      const nextCurrentVersion = Math.max(currentVersion, targetVersion);
      this.db
        .query(
          `UPDATE artifact_documents
           SET current_version = ?,
               status = ?,
               title = ?,
               template_id = ?,
               updated_at = ?
           WHERE id = ?`,
        )
        .run(
          nextCurrentVersion,
          input.status ?? String(docRow.status),
          input.title !== undefined
            ? normalizeRequiredText(input.title, "title")
            : String(docRow.title),
          input.templateId !== undefined
            ? normalizeRequiredText(input.templateId, "templateId")
            : String(docRow.template_id),
          nowIso,
          documentId,
        );

      const inserted = this.db
        .query(`SELECT * FROM artifact_revisions WHERE id = ?`)
        .get(revId) as Record<string, unknown>;
      return this.mapRevision(inserted);
    });

    return tx.immediate();
  }
}
