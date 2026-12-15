import { tool } from "ai";
import { applyTexPatches, patchTex, TexPatchError } from "../../utils/index.js";
import { PatchTexInputSchema } from "../schemas.js";
import type { PdfAgentToolRuntime } from "../runtime.js";
import type { PdfAgentTool } from "../types.js";

export function createPatchTexTool(runtime: PdfAgentToolRuntime): PdfAgentTool {
  const { state, emitStatus } = runtime;
  return tool({
    description:
      "Apply surgical exact search-and-replace patch(es) to the current .tex draft. Call read_tex before patching an existing document.",
    inputSchema: PatchTexInputSchema,
    execute: async (input) => {
      const isRepairPass =
        state.compileAttempts > 0 && state.lastCompileResult?.ok === false;
      emitStatus(isRepairPass ? "fixing_latex" : "editing_latex", {
        title: state.title,
        templateId: state.templateId,
        message: isRepairPass
          ? "Patching LaTeX source to fix compile errors"
          : "Applying surgical patch to LaTeX source",
      });

      if (state.draftTex === null) {
        return {
          ok: false,
          error:
            "No LaTeX source is loaded in memory. Call read_tex on an existing document or create_from_template first.",
        };
      }

      if (!state.hasReadTex) {
        return {
          ok: false,
          error:
            "You must call read_tex before calling patch_tex on an existing document.",
        };
      }

      const ops =
        input.patches ??
        (input.find !== undefined && input.replace !== undefined
          ? [{ find: input.find, replace: input.replace }]
          : []);

      if (ops.length === 0) {
        return {
          ok: false,
          error:
            "Provide either { find, replace } or a non-empty 'patches' array.",
        };
      }

      try {
        const patched =
          ops.length === 1 && ops[0]
            ? patchTex(state.draftTex, ops[0])
            : applyTexPatches(state.draftTex, ops);

        if (
          !patched.includes("\\documentclass") ||
          !patched.includes("\\begin{document}") ||
          !patched.includes("\\end{document}")
        ) {
          return {
            ok: false,
            error:
              "Patch rejected because it removed required document envelope (\\documentclass, \\begin{document}, or \\end{document}).",
          };
        }

        state.draftTex = patched;
        state.hasDirtyDraft = true;
        if (input.promptSummary) {
          state.promptSummary = input.promptSummary;
        }

        const lineCount = patched.replace(/\r\n/g, "\n").split("\n").length;
        emitStatus(isRepairPass ? "fixing_latex" : "editing_latex", {
          title: state.title,
          templateId: state.templateId,
          message: `Applied ${ops.length} patch(es) (${lineCount} lines)`,
        });
        return {
          ok: true,
          appliedPatches: ops.length,
          lineCount,
          message:
            "LaTeX draft patched. Call compile_pdf to verify and save the updated revision.",
        };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Failed to patch LaTeX source.";
        emitStatus(isRepairPass ? "fixing_latex" : "editing_latex", {
          error: message,
        });
        if (error instanceof TexPatchError) {
          return {
            ok: false,
            code: error.code,
            matchCount: error.matchCount,
            error: error.message,
          };
        }
        return {
          ok: false,
          error: message,
        };
      }
    },
  });
}
