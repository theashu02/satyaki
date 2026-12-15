import type { AgentArtifactType, PdfDocumentStatus } from "@satyaki/types";
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const artifactDocuments = pgTable(
  "artifact_documents",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id").notNull(),
    userId: text("user_id").notNull(),
    type: text("type").$type<AgentArtifactType>().notNull().default("pdf"),
    title: text("title").notNull(),
    templateId: text("template_id").notNull(),
    currentVersion: integer("current_version").notNull().default(0),
    status: text("status")
      .$type<PdfDocumentStatus>()
      .notNull()
      .default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("artifact_documents_user_conversation_idx").on(
      table.userId,
      table.conversationId,
      table.updatedAt,
    ),
    index("artifact_documents_conversation_idx").on(
      table.conversationId,
      table.updatedAt,
    ),
  ],
);

export const artifactRevisions = pgTable(
  "artifact_revisions",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => artifactDocuments.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    sourceCode: text("source_code").notNull(),
    pdfStoragePath: text("pdf_storage_path"),
    promptSummary: text("prompt_summary").notNull(),
    compileWarnings: jsonb("compile_warnings")
      .$type<string[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("artifact_revisions_document_version_uidx").on(
      table.documentId,
      table.version,
    ),
    index("artifact_revisions_document_created_idx").on(
      table.documentId,
      table.createdAt,
    ),
  ],
);

export type ArtifactDocumentRow = typeof artifactDocuments.$inferSelect;
export type ArtifactDocumentInsert = typeof artifactDocuments.$inferInsert;
export type ArtifactRevisionRow = typeof artifactRevisions.$inferSelect;
export type ArtifactRevisionInsert = typeof artifactRevisions.$inferInsert;
