import type { ToolSet } from "ai";
import { createCompilePdfTool } from "./compile/index.js";
import { createPdfAgentToolRuntime } from "./runtime.js";
import { createReadTexTool } from "./source/read.js";
import { createFromTemplateTool } from "./source/create.js";
import { createPatchTexTool } from "./source/patch.js";
import { createFormatDataTableTool } from "./tables/format.js";
import { createExtractUploadedPdfTool } from "./uploaded-pdf/extract.js";
import {
  PDF_AGENT_TOOL_NAMES,
  type PdfAgentToolDeps,
  type PdfAgentToolset,
} from "./types.js";

export * from "./types.js";
export { createPdfAgentSessionState } from "./state.js";
export { extractPdfStructure } from "./helpers.js";
export type { ExtractedPdfPage, ExtractedPdfStructure } from "./types.js";

export function createPdfAgentTools(deps: PdfAgentToolDeps): PdfAgentToolset {
  const runtime = createPdfAgentToolRuntime(deps);
  const tools: ToolSet = {
    [PDF_AGENT_TOOL_NAMES.readTex]: createReadTexTool(runtime),
    [PDF_AGENT_TOOL_NAMES.createFromTemplate]: createFromTemplateTool(runtime),
    [PDF_AGENT_TOOL_NAMES.patchTex]: createPatchTexTool(runtime),
    [PDF_AGENT_TOOL_NAMES.formatDataTable]: createFormatDataTableTool(runtime),
    [PDF_AGENT_TOOL_NAMES.extractUploadedPdf]:
      createExtractUploadedPdfTool(runtime),
    [PDF_AGENT_TOOL_NAMES.compilePdf]: createCompilePdfTool(runtime),
  };

  return {
    tools,
    toolNames: Object.values(PDF_AGENT_TOOL_NAMES),
    state: runtime.state,
  };
}

export const pdfAgentTools = createPdfAgentTools;
