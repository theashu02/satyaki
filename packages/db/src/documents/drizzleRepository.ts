import type {
  AgentArtifactType,
  ArtifactDocument,
  ArtifactRevision,
  PdfDocumentStatus,
} from "@satyaki/types";
import { and, asc, desc, eq, lt, sql } from "drizzle-orm";
import type { DrizzleDatabase } from "../client.js";
import {
  artifactDocuments,
  artifactRevisions,
  type ArtifactDocumentRow,
  type ArtifactRevisionRow,
} from "../schema/document-artifacts.js";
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

function toIsoString(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  const raw = String(value ?? "");
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString();
}

function parseWarnings(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item));
  }
  if (typeof value === "string" && value.length > 0) {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  }
  return [];
}

function isPgUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  return err.code === "23505" || err.cause?.code === "23505";
}

function extractRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) {
    return result as Record<string, unknown>[];
  }
  if (
    result &&
    typeof result === "object" &&
    "rows" in result &&
    Array.isArray((result as { rows?: unknown }).rows)
  ) {
    return (result as { rows: Record<string, unknown>[] }).rows;
  }
  return [];
}

export class DrizzleDocumentRepository implements DocumentRepository {
  constructor(private readonly db: DrizzleDatabase) {}

  async ensureIndexes(): Promise<void> {
    // PostgreSQL tables and unique indexes are defined in Drizzle schema & migrations.
  }

  async close(): Promise<void> {
    // Neon HTTP transport is stateless per request.
  }

  private mapDocumentRow(row: ArtifactDocumentRow): ArtifactDocument {
    return {
      id: row.id,
      conversationId: row.conversationId,
      userId: row.userId,
      type: row.type,
      title: row.title,
      templateId: row.templateId,
      currentVersion: row.currentVersion,
      status: row.status,
      createdAt: toIsoString(row.createdAt),
      updatedAt: toIsoString(row.updatedAt),
    };
  }

  private mapRevisionRow(row: ArtifactRevisionRow): ArtifactRevision {
    return {
      id: row.id,
      documentId: row.documentId,
      version: row.version,
      sourceCode: row.sourceCode,
      pdfStoragePath: row.pdfStoragePath,
      promptSummary: row.promptSummary,
      compileWarnings: parseWarnings(row.compileWarnings),
      createdAt: toIsoString(row.createdAt),
    };
  }

  private mapRawRevisionRow(row: Record<string, unknown>): ArtifactRevision {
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
      compileWarnings: parseWarnings(row.compile_warnings),
      createdAt: toIsoString(row.created_at),
    };
  }

  private async hasDocumentAccess(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<boolean> {
    if (!options?.userId) return true;
    const rows = await this.db
      .select({ id: artifactDocuments.id })
      .from(artifactDocuments)
      .where(
        and(
          eq(artifactDocuments.id, documentId),
          eq(artifactDocuments.userId, options.userId),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async createArtifactDocument(
    input: CreateArtifactDocumentInput,
  ): Promise<ArtifactDocument> {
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
    const nowIso = new Date().toISOString();

    const docValues = {
      id,
      conversationId,
      userId,
      type,
      title,
      templateId,
      currentVersion: input.initialRevision ? 1 : 0,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      if (!input.initialRevision) {
        const [inserted] = await this.db
          .insert(artifactDocuments)
          .values(docValues)
          .returning();
        if (!inserted) {
          throw new Error("Failed to insert artifact document.");
        }
        return this.mapDocumentRow(inserted);
      }

      const revId = input.initialRevision.id
        ? normalizeRequiredText(input.initialRevision.id, "initialRevision.id")
        : makeRevisionId();

      const [docRows] = await this.db.batch([
        this.db.insert(artifactDocuments).values(docValues).returning(),
        this.db.insert(artifactRevisions).values({
          id: revId,
          documentId: id,
          version: 1,
          sourceCode: input.initialRevision.sourceCode,
          pdfStoragePath: input.initialRevision.pdfStoragePath ?? null,
          promptSummary: input.initialRevision.promptSummary,
          compileWarnings: [...(input.initialRevision.compileWarnings ?? [])],
          createdAt: nowIso,
        }),
      ]);

      const inserted = docRows[0];
      if (!inserted) {
        throw new Error("Failed to insert artifact document.");
      }
      return this.mapDocumentRow(inserted);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DocumentRepositoryError(
          "DOCUMENT_ALREADY_EXISTS",
          `Document "${id}" already exists.`,
        );
      }
      throw error;
    }
  }

  async getArtifactDocumentById(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null> {
    const whereClause = options?.userId
      ? and(
          eq(artifactDocuments.id, documentId),
          eq(artifactDocuments.userId, options.userId),
        )
      : eq(artifactDocuments.id, documentId);

    const rows = await this.db
      .select()
      .from(artifactDocuments)
      .where(whereClause)
      .limit(1);
    return rows[0] ? this.mapDocumentRow(rows[0]) : null;
  }

  async listArtifactDocumentsByConversation(
    conversationId: string,
    options?: ListDocumentsOptions,
  ): Promise<ArtifactDocument[]> {
    const conditions = [eq(artifactDocuments.conversationId, conversationId)];
    if (options?.userId) {
      conditions.push(eq(artifactDocuments.userId, options.userId));
    }
    if (options?.type) {
      conditions.push(eq(artifactDocuments.type, options.type));
    }

    const rows = await this.db
      .select()
      .from(artifactDocuments)
      .where(and(...conditions))
      .orderBy(desc(artifactDocuments.updatedAt))
      .limit(clampListLimit(options?.limit));

    return rows.map((row) => this.mapDocumentRow(row));
  }

  async updateArtifactDocumentStatus(
    documentId: string,
    status: PdfDocumentStatus,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null> {
    const whereClause = options?.userId
      ? and(
          eq(artifactDocuments.id, documentId),
          eq(artifactDocuments.userId, options.userId),
        )
      : eq(artifactDocuments.id, documentId);

    const rows = await this.db
      .update(artifactDocuments)
      .set({
        status,
        updatedAt: new Date().toISOString(),
      })
      .where(whereClause)
      .returning();

    return rows[0] ? this.mapDocumentRow(rows[0]) : null;
  }

  async getLatestRevision(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null> {
    if (options?.userId) {
      const rows = await this.db
        .select({ revision: artifactRevisions })
        .from(artifactRevisions)
        .innerJoin(
          artifactDocuments,
          eq(artifactRevisions.documentId, artifactDocuments.id),
        )
        .where(
          and(
            eq(artifactRevisions.documentId, documentId),
            eq(artifactDocuments.userId, options.userId),
          ),
        )
        .orderBy(desc(artifactRevisions.version))
        .limit(1);
      return rows[0] ? this.mapRevisionRow(rows[0].revision) : null;
    }
    const rows = await this.db
      .select()
      .from(artifactRevisions)
      .where(eq(artifactRevisions.documentId, documentId))
      .orderBy(desc(artifactRevisions.version))
      .limit(1);
    return rows[0] ? this.mapRevisionRow(rows[0]) : null;
  }

  async listRevisions(
    documentId: string,
    options?: ListRevisionsOptions,
  ): Promise<ArtifactRevision[]> {
    const conditions = [eq(artifactRevisions.documentId, documentId)];
    if (options?.beforeVersion !== undefined) {
      conditions.push(lt(artifactRevisions.version, options.beforeVersion));
    }
    const orderBy =
      options?.order === "asc"
        ? asc(artifactRevisions.version)
        : desc(artifactRevisions.version);

    if (options?.userId) {
      conditions.push(eq(artifactDocuments.userId, options.userId));
      const rows = await this.db
        .select({ revision: artifactRevisions })
        .from(artifactRevisions)
        .innerJoin(
          artifactDocuments,
          eq(artifactRevisions.documentId, artifactDocuments.id),
        )
        .where(and(...conditions))
        .orderBy(orderBy)
        .limit(clampListLimit(options?.limit));
      return rows.map((row) => this.mapRevisionRow(row.revision));
    }

    const rows = await this.db
      .select()
      .from(artifactRevisions)
      .where(and(...conditions))
      .orderBy(orderBy)
      .limit(clampListLimit(options?.limit));

    return rows.map((row) => this.mapRevisionRow(row));
  }

  async getRevisionByVersion(
    documentId: string,
    version: number,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null> {
    if (!Number.isInteger(version) || version < 1) {
      return null;
    }
    if (options?.userId) {
      const rows = await this.db
        .select({ revision: artifactRevisions })
        .from(artifactRevisions)
        .innerJoin(
          artifactDocuments,
          eq(artifactRevisions.documentId, artifactDocuments.id),
        )
        .where(
          and(
            eq(artifactRevisions.documentId, documentId),
            eq(artifactRevisions.version, version),
            eq(artifactDocuments.userId, options.userId),
          ),
        )
        .limit(1);
      return rows[0] ? this.mapRevisionRow(rows[0].revision) : null;
    }
    const rows = await this.db
      .select()
      .from(artifactRevisions)
      .where(
        and(
          eq(artifactRevisions.documentId, documentId),
          eq(artifactRevisions.version, version),
        ),
      )
      .limit(1);
    return rows[0] ? this.mapRevisionRow(rows[0]) : null;
  }

  async saveNewRevision(input: SaveNewRevisionInput): Promise<ArtifactRevision> {
    const documentId = normalizeRequiredText(input.documentId, "documentId");
    const revId = input.id
      ? normalizeRequiredText(input.id, "id")
      : makeRevisionId();
    const explicitVersion =
      input.version !== undefined
        ? assertValidRevisionVersion(input.version)
        : null;
    const nowIso = new Date().toISOString();
    const compileWarningsJson = JSON.stringify([
      ...(input.compileWarnings ?? []),
    ]);
    const nextTitle =
      input.title !== undefined
        ? normalizeRequiredText(input.title, "title")
        : null;
    const nextTemplateId =
      input.templateId !== undefined
        ? normalizeRequiredText(input.templateId, "templateId")
        : null;

    const userFilter = input.userId
      ? sql`AND user_id = ${input.userId}`
      : sql.empty();
    const expectedVersionFilter =
      input.expectedVersion !== undefined
        ? sql`AND current_version = ${input.expectedVersion}`
        : sql.empty();
    const assignedVersionExpr =
      explicitVersion !== null
        ? sql`${explicitVersion}::integer`
        : sql`GREATEST(td.current_version, COALESCE((SELECT MAX(version) FROM artifact_revisions WHERE document_id = td.id), 0)) + 1`;

    try {
      const result = await this.db.execute(sql`
        WITH target_doc AS (
          SELECT id, current_version
          FROM artifact_documents
          WHERE id = ${documentId}
            ${userFilter}
            ${expectedVersionFilter}
          FOR UPDATE
        ),
        next_ver AS (
          SELECT
            td.id,
            ${assignedVersionExpr} AS ver
          FROM target_doc td
        ),
        updated_doc AS (
          UPDATE artifact_documents d
          SET
            current_version = GREATEST(d.current_version, nv.ver),
            status = COALESCE(${input.status ?? null}::text, d.status),
            title = COALESCE(${nextTitle}::text, d.title),
            template_id = COALESCE(${nextTemplateId}::text, d.template_id),
            updated_at = ${nowIso}::timestamptz
          FROM next_ver nv
          WHERE d.id = nv.id
          RETURNING d.id, nv.ver AS assigned_version
        )
        INSERT INTO artifact_revisions (
          id, document_id, version, source_code, pdf_storage_path,
          prompt_summary, compile_warnings, created_at
        )
        SELECT
          ${revId},
          ud.id,
          ud.assigned_version,
          ${input.sourceCode},
          ${input.pdfStoragePath ?? null}::text,
          ${input.promptSummary},
          ${compileWarningsJson}::jsonb,
          ${nowIso}::timestamptz
        FROM updated_doc ud
        RETURNING
          id,
          document_id,
          version,
          source_code,
          pdf_storage_path,
          prompt_summary,
          compile_warnings,
          created_at
      `);

      const rows = extractRows(result);
      if (rows[0]) {
        return this.mapRawRevisionRow(rows[0]);
      }

      const existing = await this.getArtifactDocumentById(documentId, {
        userId: input.userId,
      });
      if (!existing) {
        throw new DocumentRepositoryError(
          "NOT_FOUND",
          `Document "${documentId}" was not found.`,
        );
      }
      throw new DocumentRepositoryError(
        "VERSION_CONFLICT",
        `Expected document version ${input.expectedVersion}, found ${existing.currentVersion}.`,
      );
    } catch (error) {
      if (error instanceof DocumentRepositoryError) {
        throw error;
      }
      if (isPgUniqueViolation(error)) {
        throw new DocumentRepositoryError(
          "VERSION_CONFLICT",
          `Revision already exists for document "${documentId}".`,
        );
      }
      throw error;
    }
  }
}
