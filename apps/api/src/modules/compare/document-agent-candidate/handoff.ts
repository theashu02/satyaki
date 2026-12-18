import { tool, type ToolSet } from "@satyaki/ai";
import { createPdfSession, documentArtifactEvent } from "./session.js";
import type { EmitCompareEvent } from "../event-stream.js";
import { z } from "zod";
import type { LatexPdfCandidateContext } from "./types.js";

export function buildPdfAgentHandoffTool(params: {
  modelId: string;
  context: LatexPdfCandidateContext;
  disableReasoning: boolean;
  signal: AbortSignal;
  emit: EmitCompareEvent;
}): ToolSet[string] {
  const { context, emit } = params;
  const { agent, execution } = createPdfSession(params);

  return tool({
    description:
      "Delegate PDF document creation or surgical LaTeX editing to the specialized LuaLaTeX PDF agent when the user asks to generate, format, or update a PDF deliverable.",
    inputSchema: z.object({
      prompt: z.string().min(1),
      title: z.string().optional(),
      templateId: z.string().optional(),
    }),
    execute: async (input) => {
      if (!agent.run) {
        throw new Error("PDF agent runner is unavailable.");
      }

      const result = await agent.run(execution, context.services, {
        prompt: input.prompt,
        title: input.title,
        templateId: input.templateId,
        selectedVersion: context.selectedVersion,
      });

      await emit(documentArtifactEvent(result.document, result.revision));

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
