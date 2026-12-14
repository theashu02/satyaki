import { tool } from "ai";
import { getPdfLatexTemplate } from "../../templates/index.js";
import { CreateFromTemplateInputSchema } from "../schemas.js";
import type { PdfAgentToolRuntime } from "../runtime.js";
import type { PdfAgentTool } from "../types.js";

export function createFromTemplateTool(runtime: PdfAgentToolRuntime): PdfAgentTool {
  const { state, emitStatus } = runtime;
  return tool({
    description:
      "Initialize a new .tex draft from a locked LuaLaTeX template (executive-report, invoice, proposal, interactive-form). Supply only inner bodyTex without \\documentclass or \\begin{document}.",
    inputSchema: CreateFromTemplateInputSchema,
    execute: async (input) => {
      emitStatus("editing_latex", {
        title: input.title,
        templateId: input.templateId,
        message: `Assembling draft from ${input.templateId} template`,
      });

      const template = getPdfLatexTemplate(input.templateId);
      if (!template) {
        return {
          ok: false,
          error: `Unknown templateId "${input.templateId}".`,
        };
      }

      if (
        /\\documentclass\b|\\usepackage\b|\\begin\{document\}|\\end\{document\}/.test(
          input.bodyTex,
        )
      ) {
        return {
          ok: false,
          error:
            "bodyTex must contain only inner LaTeX body content. Do not include \\documentclass, \\usepackage, \\begin{document}, or \\end{document}; the template preamble is locked.",
        };
      }

      const fullTex = template.buildDocument({
        title: input.title,
        subtitle: input.subtitle,
        author: input.author,
        bodyTex: input.bodyTex,
      });

      state.draftTex = fullTex;
      state.templateId = template.id;
      state.title = input.title;
      state.subtitle = input.subtitle;
      state.author = input.author;
      state.promptSummary =
        input.promptSummary ?? `Created ${template.name} draft: ${input.title}`;
      state.hasReadTex = true;
      state.hasDirtyDraft = true;

      const lineCount = fullTex.replace(/\r\n/g, "\n").split("\n").length;
      emitStatus("editing_latex", {
        title: input.title,
        templateId: template.id,
        message: `Prepared ${lineCount} lines from ${template.id}`,
      });
      return {
        ok: true,
        templateId: template.id,
        title: input.title,
        lineCount,
        message:
          "Draft .tex created from template. Call compile_pdf next to compile and persist this revision.",
      };
    },
  });
}
