import { tool } from "ai";
import {
  buildDocumentPdfStorageKey,
  createArtifactDocument,
  getArtifactDocumentById,
  saveNewRevision,
  updateArtifactDocumentStatus,
} from "@satyaki/db/documents";
import { CompilePdfInputSchema } from "../schemas.js";
import type { PdfAgentToolRuntime } from "../runtime.js";
import type { PdfAgentTool } from "../types.js";

export function createCompilePdfTool(runtime: PdfAgentToolRuntime): PdfAgentTool {
  const { context, services, state, emitStatus } = runtime;
  return tool({
    description:
      "Compile the current .tex draft to PDF using LuaLaTeX. On success, stores the PDF binary and saves a new ArtifactRevision in the database. On failure, returns line errors and log tail for repair (max 3 attempts per turn).",
    inputSchema: CompilePdfInputSchema,
    execute: async (input) => {
      if (state.draftTex === null) {
        return {
          ok: false,
          error:
            "No LaTeX source in memory to compile. Call create_from_template or read_tex first.",
        };
      }

      if (state.compileAttempts >= state.maxCompileAttempts) {
        emitStatus("failed", {
          error: `Maximum compile attempts (${state.maxCompileAttempts}) reached.`,
        });
        return {
          ok: false,
          retryLimitReached: true,
          attemptsUsed: state.compileAttempts,
          maxCompileAttempts: state.maxCompileAttempts,
          errors: [
            {
              line: null,
              message: `Maximum compile attempts (${state.maxCompileAttempts}) reached for this turn.`,
              context: "",
            },
          ],
          rawLogTail: "Compile retry budget exhausted.",
        };
      }

      state.compileAttempts += 1;
      emitStatus("compiling_pdf", {
        title: state.title,
        templateId: state.templateId,
        message: `Compiling PDF (attempt ${state.compileAttempts}/${state.maxCompileAttempts})`,
      });

      try {
        const compileResult = await services.compiler.compile({
          tex: state.draftTex,
          ...(Object.keys(state.assets).length > 0
            ? { assets: state.assets }
            : {}),
          signal: context.abortSignal,
        });

        state.lastCompileResult = compileResult;

        if (!compileResult.ok) {
          const remaining = state.maxCompileAttempts - state.compileAttempts;
          if (remaining > 0) {
            emitStatus("fixing_latex", {
              title: state.title,
              templateId: state.templateId,
              message: `Compilation failed with ${compileResult.errors.length} error(s); repairing LaTeX`,
            });
          } else {
            if (state.documentId) {
              await updateArtifactDocumentStatus(
                services.repository,
                state.documentId,
                "error",
                { userId: context.userId },
              ).catch(() => {});
            }
            emitStatus("failed", {
              title: state.title,
              templateId: state.templateId,
              error:
                compileResult.errors[0]?.message ?? "LaTeX compilation failed.",
            });
          }

          return {
            ok: false,
            attemptsUsed: state.compileAttempts,
            remainingAttempts: remaining,
            errors: compileResult.errors,
            rawLogTail: compileResult.rawLogTail,
          };
        }

        const pdfBytes = new Uint8Array(
          Buffer.from(compileResult.pdfBase64, "base64"),
        );

        let doc = state.document;
        if (!doc && context.documentId) {
          const existingDoc = await getArtifactDocumentById(
            services.repository,
            context.documentId,
            { userId: context.userId },
          );
          if (existingDoc) {
            if (existingDoc.conversationId !== context.conversationId) {
              throw new Error(
                `Document "${context.documentId}" does not belong to this conversation.`,
              );
            }
            doc = existingDoc;
            state.document = existingDoc;
            state.documentId = existingDoc.id;
          }
        }
        if (!doc) {
          doc = await createArtifactDocument(services.repository, {
            ...(context.documentId ? { id: context.documentId } : {}),
            conversationId: context.conversationId,
            userId: context.userId,
            type: "pdf",
            title: state.title,
            templateId: state.templateId,
            status: "ready",
          });
          state.document = doc;
          state.documentId = doc.id;
        }

        const nextVersion = doc.currentVersion + 1;
        const pdfStoragePath = buildDocumentPdfStorageKey(doc.id, nextVersion);
        await services.storage.putBytes(
          pdfStoragePath,
          pdfBytes,
          "application/pdf",
        );

        const revision = await saveNewRevision(services.repository, {
          documentId: doc.id,
          userId: context.userId,
          expectedVersion: doc.currentVersion,
          sourceCode: state.draftTex,
          pdfStoragePath,
          promptSummary: input.promptSummary ?? state.promptSummary,
          compileWarnings: compileResult.warnings,
          status: "ready",
          title: state.title,
          templateId: state.templateId,
        });

        state.savedRevision = revision;
        state.document = {
          ...doc,
          currentVersion: revision.version,
          status: "ready",
          title: state.title,
          templateId: state.templateId,
          updatedAt: revision.createdAt,
        };
        state.hasDirtyDraft = false;

        emitStatus("ready", {
          version: revision.version,
          title: state.title,
          templateId: state.templateId,
          message: `Compiled v${revision.version} successfully`,
        });

        return {
          ok: true,
          version: revision.version,
          documentId: doc.id,
          warnings: revision.compileWarnings,
          ...(compileResult.pageCount !== undefined
            ? { pageCount: compileResult.pageCount }
            : {}),
          pdfStoragePath,
        };
      } catch (error) {
        if (context.abortSignal?.aborted) {
          throw error;
        }
        const message =
          error instanceof Error
            ? error.message
            : "Unexpected failure during PDF compilation.";
        emitStatus("failed", {
          title: state.title,
          templateId: state.templateId,
          error: message,
        });
        return {
          ok: false,
          attemptsUsed: state.compileAttempts,
          remainingAttempts: Math.max(
            0,
            state.maxCompileAttempts - state.compileAttempts,
          ),
          errors: [{ line: null, message, context: "" }],
          rawLogTail: message,
        };
      }
    },
  });
}
