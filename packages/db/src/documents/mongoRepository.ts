import type { Collection, Db } from "mongodb";
import { acquireSharedMongoClient } from "../shared/mongo.js";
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

interface ArtifactDocumentDoc extends ArtifactDocument {
  _id: string;
}

interface ArtifactRevisionDoc extends ArtifactRevision {
  _id: string;
}

function stripMongoId<T extends { _id: string }>(doc: T): Omit<T, "_id"> {
  const { _id: _ignored, ...rest } = doc;
  void _ignored;
  return rest;
}

function isMongoDuplicateKeyError(error: unknown): boolean {
  return (
    Boolean(error) &&
    typeof error === "object" &&
    (error as { code?: unknown }).code === 11000
  );
}

export class MongoDocumentRepository implements DocumentRepository {
  private readonly mongo: ReturnType<typeof acquireSharedMongoClient>;
  private readonly dbName: string;
  private indexesPromise: Promise<void> | null = null;

  constructor(uri: string, dbName = "satyaki_pdf") {
    this.mongo = acquireSharedMongoClient(uri);
    this.dbName = dbName;
  }

  private getDb(): Promise<Db> {
    return this.mongo.getDb(this.dbName);
  }

  private async collections(): Promise<{
    documents: Collection<ArtifactDocumentDoc>;
    revisions: Collection<ArtifactRevisionDoc>;
  }> {
    const db = await this.getDb();
    return {
      documents: db.collection<ArtifactDocumentDoc>("artifact_documents"),
      revisions: db.collection<ArtifactRevisionDoc>("artifact_revisions"),
    };
  }

  ensureIndexes(): Promise<void> {
    if (!this.indexesPromise) {
      this.indexesPromise = (async () => {
        const { documents, revisions } = await this.collections();
        await Promise.all([
          documents.createIndex({ id: 1 }, { unique: true }),
          documents.createIndex({ userId: 1, conversationId: 1, updatedAt: -1 }),
          documents.createIndex({ conversationId: 1, updatedAt: -1 }),

          revisions.createIndex({ id: 1 }, { unique: true }),
          revisions.createIndex({ documentId: 1, version: 1 }, { unique: true }),
          revisions.createIndex({ documentId: 1, version: -1 }),
        ]);
      })().catch((error) => {
        this.indexesPromise = null;
        throw error;
      });
    }
    return this.indexesPromise;
  }

  async close(): Promise<void> {
    this.indexesPromise = null;
    await this.mongo.release();
  }

  private async hasDocumentAccess(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<boolean> {
    if (!options?.userId) return true;
    const { documents } = await this.collections();
    const doc = await documents.findOne(
      { _id: documentId, userId: options.userId },
      { projection: { _id: 1 } },
    );
    return Boolean(doc);
  }

  async createArtifactDocument(
    input: CreateArtifactDocumentInput,
  ): Promise<ArtifactDocument> {
    await this.ensureIndexes();
    const { documents, revisions } = await this.collections();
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

    const doc: ArtifactDocumentDoc = {
      _id: id,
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

    if (!input.initialRevision) {
      try {
        await documents.insertOne(doc);
        return stripMongoId(doc);
      } catch (error) {
        if (isMongoDuplicateKeyError(error)) {
          throw new DocumentRepositoryError(
            "DOCUMENT_ALREADY_EXISTS",
            `Document "${id}" already exists.`,
          );
        }
        throw error;
      }
    }

    const revId = input.initialRevision.id
      ? normalizeRequiredText(input.initialRevision.id, "initialRevision.id")
      : makeRevisionId();
    const revDoc: ArtifactRevisionDoc = {
      _id: revId,
      id: revId,
      documentId: id,
      version: 1,
      sourceCode: input.initialRevision.sourceCode,
      pdfStoragePath: input.initialRevision.pdfStoragePath ?? null,
      promptSummary: input.initialRevision.promptSummary,
      compileWarnings: [...(input.initialRevision.compileWarnings ?? [])],
      createdAt: nowIso,
    };

    const session = (await this.mongo.getClient()).startSession();
    try {
      await session.withTransaction(async () => {
        await documents.insertOne(doc, { session });
        await revisions.insertOne(revDoc, { session });
      });
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new DocumentRepositoryError(
          "DOCUMENT_ALREADY_EXISTS",
          `Document "${id}" already exists.`,
        );
      }
      throw error;
    } finally {
      await session.endSession();
    }

    return stripMongoId(doc);
  }

  async getArtifactDocumentById(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null> {
    await this.ensureIndexes();
    const { documents } = await this.collections();
    const filter: Record<string, unknown> = { _id: documentId };
    if (options?.userId) {
      filter.userId = options.userId;
    }
    const doc = await documents.findOne(filter);
    return doc ? stripMongoId(doc) : null;
  }

  async listArtifactDocumentsByConversation(
    conversationId: string,
    options?: ListDocumentsOptions,
  ): Promise<ArtifactDocument[]> {
    await this.ensureIndexes();
    const { documents } = await this.collections();
    const filter: Record<string, unknown> = { conversationId };
    if (options?.userId) filter.userId = options.userId;
    if (options?.type) filter.type = options.type;

    const docs = await documents
      .find(filter)
      .sort({ updatedAt: -1 })
      .limit(clampListLimit(options?.limit))
      .toArray();

    return docs.map(stripMongoId);
  }

  async updateArtifactDocumentStatus(
    documentId: string,
    status: PdfDocumentStatus,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactDocument | null> {
    await this.ensureIndexes();
    const { documents } = await this.collections();
    const filter: Record<string, unknown> = { _id: documentId };
    if (options?.userId) filter.userId = options.userId;

    const updated = await documents.findOneAndUpdate(
      filter,
      {
        $set: {
          status,
          updatedAt: new Date().toISOString(),
        },
      },
      { returnDocument: "after" },
    );

    return updated ? stripMongoId(updated) : null;
  }

  async getLatestRevision(
    documentId: string,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null> {
    await this.ensureIndexes();
    if (!(await this.hasDocumentAccess(documentId, options))) {
      return null;
    }
    const { revisions } = await this.collections();
    const doc = await revisions
      .find({ documentId })
      .sort({ version: -1 })
      .limit(1)
      .next();
    return doc ? stripMongoId(doc) : null;
  }

  async listRevisions(
    documentId: string,
    options?: ListRevisionsOptions,
  ): Promise<ArtifactRevision[]> {
    await this.ensureIndexes();
    if (!(await this.hasDocumentAccess(documentId, options))) {
      return [];
    }
    const { revisions } = await this.collections();
    const filter: Record<string, unknown> = { documentId };
    if (options?.beforeVersion !== undefined) {
      filter.version = { $lt: options.beforeVersion };
    }
    const direction = options?.order === "asc" ? 1 : -1;

    const docs = await revisions
      .find(filter)
      .sort({ version: direction })
      .limit(clampListLimit(options?.limit))
      .toArray();

    return docs.map(stripMongoId);
  }

  async getRevisionByVersion(
    documentId: string,
    version: number,
    options?: DocumentQueryOptions,
  ): Promise<ArtifactRevision | null> {
    await this.ensureIndexes();
    if (!Number.isInteger(version) || version < 1) {
      return null;
    }
    if (!(await this.hasDocumentAccess(documentId, options))) {
      return null;
    }
    const { revisions } = await this.collections();
    const doc = await revisions.findOne({ documentId, version });
    return doc ? stripMongoId(doc) : null;
  }

  async saveNewRevision(input: SaveNewRevisionInput): Promise<ArtifactRevision> {
    await this.ensureIndexes();
    const documentId = normalizeRequiredText(input.documentId, "documentId");
    const revId = input.id
      ? normalizeRequiredText(input.id, "id")
      : makeRevisionId();
    if (input.version !== undefined) {
      assertValidRevisionVersion(input.version);
    }
    const nowIso = new Date().toISOString();
    const compileWarnings = [...(input.compileWarnings ?? [])];
    const { documents, revisions } = await this.collections();

    const session = (await this.mongo.getClient()).startSession();
    let created: ArtifactRevision | null = null;

    try {
      await session.withTransaction(async () => {
        const filter: Record<string, unknown> = { _id: documentId };
        if (input.userId) {
          filter.userId = input.userId;
        }
        const doc = await documents.findOne(filter, { session });
        if (!doc) {
          throw new DocumentRepositoryError(
            "NOT_FOUND",
            `Document "${documentId}" was not found.`,
          );
        }

        if (
          input.expectedVersion !== undefined &&
          doc.currentVersion !== input.expectedVersion
        ) {
          throw new DocumentRepositoryError(
            "VERSION_CONFLICT",
            `Expected document version ${input.expectedVersion}, found ${doc.currentVersion}.`,
          );
        }

        let targetVersion = input.version;
        if (targetVersion === undefined) {
          const latest = await revisions
            .find({ documentId }, { session })
            .sort({ version: -1 })
            .limit(1)
            .next();
          targetVersion =
            Math.max(doc.currentVersion, latest?.version ?? 0) + 1;
        }

        const revDoc: ArtifactRevisionDoc = {
          _id: revId,
          id: revId,
          documentId,
          version: targetVersion,
          sourceCode: input.sourceCode,
          pdfStoragePath: input.pdfStoragePath ?? null,
          promptSummary: input.promptSummary,
          compileWarnings,
          createdAt: nowIso,
        };

        await revisions.insertOne(revDoc, { session });

        await documents.updateOne(
          { _id: documentId },
          {
            $set: {
              currentVersion: Math.max(doc.currentVersion, targetVersion),
              status: input.status ?? doc.status,
              title:
                input.title !== undefined
                  ? normalizeRequiredText(input.title, "title")
                  : doc.title,
              templateId:
                input.templateId !== undefined
                  ? normalizeRequiredText(input.templateId, "templateId")
                  : doc.templateId,
              updatedAt: nowIso,
            },
          },
          { session },
        );

        created = stripMongoId(revDoc);
      });
    } catch (error) {
      if (error instanceof DocumentRepositoryError) {
        throw error;
      }
      if (isMongoDuplicateKeyError(error)) {
        throw new DocumentRepositoryError(
          "VERSION_CONFLICT",
          `Revision already exists for document "${documentId}".`,
        );
      }
      throw error;
    } finally {
      await session.endSession();
    }

    if (!created) {
      throw new DocumentRepositoryError(
        "NOT_FOUND",
        `Failed to save revision for document "${documentId}".`,
      );
    }
    return created;
  }
}
