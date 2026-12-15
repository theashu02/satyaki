import { tool } from "ai";
import { ExtractUploadedPdfInputSchema } from "../schemas.js";
import { extractPdfStructure, resolveUploadedPdfBytes } from "../helpers.js";
import type { PdfAgentToolRuntime } from "../runtime.js";
import type { PdfAgentTool } from "../types.js";

export function createExtractUploadedPdfTool(runtime: PdfAgentToolRuntime): PdfAgentTool {
  const { emitStatus, deps } = runtime;
  return tool({
    description:
      "Extract page text and structure from an uploaded external PDF (by base64 buffer, storageKey, or authorized filePath) so it can be rebuilt cleanly using create_from_template.",
    inputSchema: ExtractUploadedPdfInputSchema,
    execute: async (input) => {
      emitStatus("reading_source", {
        message: "Extracting text and structure from uploaded PDF",
      });

      try {
        const bytes = await resolveUploadedPdfBytes(input, deps);
        const extracted = await extractPdfStructure(bytes, {
          maxPages: input.maxPages,
          maxChars: input.maxChars,
        });
        emitStatus("reading_source", {
          message: `Extracted ${extracted.pageCount} page(s) from uploaded PDF`,
        });
        return {
          ok: true,
          ...extracted,
        };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Failed to extract uploaded PDF contents.";
        emitStatus("reading_source", { error: message });
        return {
          ok: false,
          error: message,
        };
      }
    },
  });
}
