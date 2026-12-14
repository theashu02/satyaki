import { tool } from "ai";
import {
  getArtifactDocumentById,
  getLatestRevision,
  getRevisionByVersion,
} from "@satyaki/db/documents";
import { ReadTexInputSchema } from "../schemas.js";
import { formatNumberedLines } from "../helpers.js";
import type { PdfAgentToolRuntime } from "../runtime.js";
import type { PdfAgentTool } from "../types.js";

export function createReadTexTool(runtime: PdfAgentToolRuntime): PdfAgentTool {
  const { context, services, state, emitStatus } = runtime;
  return tool({
    description:
      "Read the current document's LaTeX (.tex) source with 1-based line numbers. Supports optional startLine/endLine slicing and optional version lookup.",
    inputSchema: ReadTexInputSchema,
    execute: async (input) => {
      emitStatus("reading_source", { message: "Reading LaTeX source" });

      try {
        const targetDocId =
          input.documentId ?? state.documentId ?? context.documentId;

        if (
          state.draftTex !== null &&
          input.version === undefined &&
          (!input.documentId || input.documentId === state.documentId)
        ) {
          state.hasReadTex = true;
          const sliced = formatNumberedLines(
            state.draftTex,
            input.startLine,
            input.endLine,
          );
          emitStatus("reading_source", {
            version: state.document?.currentVersion ?? 0,
            message: `Read ${sliced.totalLines} lines of LaTeX source`,
          });
          return {
            ok: true,
            documentId: state.documentId,
            title: state.title,
            templateId: state.templateId,
            version: state.document?.currentVersion ?? 0,
            isDirtyDraft: state.hasDirtyDraft,
            ...sliced,
          };
        }

        if (!targetDocId) {
          emitStatus("reading_source", {
            error: "No active PDF document exists yet.",
          });
          return {
            ok: false,
            error:
              "No active PDF document exists yet. Use create_from_template to start a new document.",
          };
        }

        const doc = await getArtifactDocumentById(
          services.repository,
          targetDocId,
          { userId: context.userId },
        );
        if (!doc || doc.conversationId !== context.conversationId) {
          emitStatus("reading_source", {
            error: `Document "${targetDocId}" not found.`,
          });
          return {
            ok: false,
            error: `Document "${targetDocId}" was not found in this conversation.`,
          };
        }

        const revision =
          input.version !== undefined
            ? await getRevisionByVersion(
                services.repository,
                doc.id,
                input.version,
                { userId: context.userId },
              )
            : await getLatestRevision(services.repository, doc.id, {
                userId: context.userId,
              });

        if (!revision) {
          emitStatus("reading_source", {
            error: "Requested revision was not found.",
          });
          return {
            ok: false,
            error:
              input.version !== undefined
                ? `Revision v${input.version} was not found for document "${doc.id}".`
                : `Document "${doc.id}" has no saved revisions yet.`,
          };
        }

        state.documentId = doc.id;
        state.document = doc;
        state.templateId = doc.templateId;
        state.title = doc.title;
        if (
          input.version === undefined ||
          input.version === doc.currentVersion
        ) {
          state.draftTex = revision.sourceCode;
          state.hasDirtyDraft = false;
        }
        state.hasReadTex = true;

        const sliced = formatNumberedLines(
          revision.sourceCode,
          input.startLine,
          input.endLine,
        );
        emitStatus("reading_source", {
          version: revision.version,
          title: doc.title,
          templateId: doc.templateId,
          message: `Read v${revision.version} (${sliced.totalLines} lines)`,
        });
        return {
          ok: true,
          documentId: doc.id,
          title: doc.title,
          templateId: doc.templateId,
          version: revision.version,
          isDirtyDraft: false,
          ...sliced,
        };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Failed to read .tex source.";
        emitStatus("reading_source", { error: message });
        return { ok: false, error: message };
      }
    },
  });
}
