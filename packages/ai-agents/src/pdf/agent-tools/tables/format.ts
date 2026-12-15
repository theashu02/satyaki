import { tool } from "ai";
import { buildLatexTable, buildLatexTableFromCsv } from "../../utils/index.js";
import { FormatDataTableInputSchema } from "../schemas.js";
import type { PdfAgentToolRuntime } from "../runtime.js";
import type { DocumentAgentToolStatus } from "@satyaki/types";
import type { PdfAgentTool } from "../types.js";

export function createFormatDataTableTool(runtime: PdfAgentToolRuntime): PdfAgentTool {
  const { state, emitStatus } = runtime;
  return tool({
    description:
      "Deterministically convert structured JSON (headers + rows) or CSV text into a properly escaped booktabs + tabularx LaTeX table.",
    inputSchema: FormatDataTableInputSchema,
    execute: async (input) => {
      const editPhase: DocumentAgentToolStatus =
        state.compileAttempts > 0 && state.lastCompileResult?.ok === false
          ? "fixing_latex"
          : "editing_latex";
      emitStatus(editPhase, { message: "Formatting LaTeX data table" });

      try {
        let latex: string;
        if (input.csv !== undefined) {
          latex = buildLatexTableFromCsv(input.csv, {
            ...(input.caption !== undefined ? { caption: input.caption } : {}),
            ...(input.align !== undefined ? { align: input.align } : {}),
          });
        } else if (input.headers && input.rows) {
          latex = buildLatexTable({
            headers: input.headers,
            rows: input.rows,
            ...(input.caption !== undefined ? { caption: input.caption } : {}),
            ...(input.align !== undefined ? { align: input.align } : {}),
          });
        } else {
          emitStatus(editPhase, {
            error: "Provide either 'csv' or both 'headers' and 'rows' arrays.",
          });
          return {
            ok: false,
            error: "Provide either 'csv' or both 'headers' and 'rows' arrays.",
          };
        }

        emitStatus(editPhase, { message: "Formatted LaTeX data table" });
        return {
          ok: true,
          latex,
        };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Failed to format LaTeX table.";
        emitStatus(editPhase, { error: message });
        return {
          ok: false,
          error: message,
        };
      }
    },
  });
}
