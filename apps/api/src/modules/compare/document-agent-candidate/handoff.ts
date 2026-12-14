import { getModel, tool, type CompareEvent, type ToolSet } from "@satyaki/ai";
import { createPdfAgent } from "@satyaki/ai-agents";
import { z } from "zod";
import type { LatexPdfCandidateContext } from "./types.js";

export function buildPdfAgentHandoffTool(params: {
  modelId: string;
  context: LatexPdfCandidateContext;
  disableReasoning: boolean;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): ToolSet[string] {
  const { modelId, context, disableReasoning, signal, emit } = params;
  const model =
    context.modelOverride ?? getModel(modelId, { disableReasoning });
  const pdfAgent = createPdfAgent({
    model,
    services: context.services,
    resolveUploadedPdf: context.resolveUploadedPdf,
  });

  return tool({
    description:
      "Delegate PDF document creation or surgical LaTeX editing to the specialized LuaLaTeX PDF agent when the user asks to generate, format, or update a PDF deliverable.",
    inputSchema: z.object({
      prompt: z.string().min(1),
      title: z.string().optional(),
      templateId: z.string().optional(),
    }),
    execute: async (input) => {
      if (!pdfAgent.run) {
        throw new Error("PDF agent runner is unavailable.");
      }

      const result = await pdfAgent.run(
        {
          documentId: context.activeArtifactId,
          conversationId: context.chatId,
          userId: context.ownerId,
          requestId: context.requestId,
          abortSignal: signal,
          onStatus: (status, details) => {
            if (signal.aborted) return;
            emit({
              event: "document_status",
              data: {
                documentId:
                  details?.documentId ?? context.activeArtifactId ?? "",
                artifactType: "pdf",
                status,
                ...(details?.version !== undefined
                  ? { version: details.version }
                  : {}),
                ...(details?.title !== undefined
                  ? { title: details.title }
                  : {}),
                ...(details?.templateId !== undefined
                  ? { templateId: details.templateId }
                  : {}),
                ...(details?.message !== undefined
                  ? { message: details.message }
                  : {}),
                ...(details?.error !== undefined
                  ? { error: details.error }
                  : {}),
              },
            });
          },
        },
        context.services,
        {
          prompt: input.prompt,
          title: input.title,
          templateId: input.templateId,
          selectedVersion: context.selectedVersion,
        },
      );

      emit({
        event: "document_artifact",
        data: {
          documentId: result.document.id,
          version: result.revision.version,
          title: result.document.title,
          templateId: result.document.templateId,
          type: result.document.type,
          pdfStoragePath: result.revision.pdfStoragePath,
          warnings: result.revision.compileWarnings,
        },
      });

      return {
        ok: true,
        documentId: result.document.id,
        version: result.revision.version,
        title: result.document.title,
        summary: result.summary,
      };
    },
  });
}
