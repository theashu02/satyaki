import type {
  ArtifactDocument,
  ArtifactRevision,
  DocumentAgentToolStatus,
  PdfCompileResult,
} from "@satyaki/types";
import type {
  AgentExecutionContext,
  DocumentAgentServices,
} from "../../core/types.js";
import type { ToolSet } from "ai";

export type PdfAgentTool = ToolSet[string];

export const PDF_AGENT_TOOL_NAMES = {
  readTex: "read_tex",
  createFromTemplate: "create_from_template",
  patchTex: "patch_tex",
  formatDataTable: "format_data_table",
  extractUploadedPdf: "extract_uploaded_pdf",
  compilePdf: "compile_pdf",
} as const;

export type PdfAgentToolName =
  (typeof PDF_AGENT_TOOL_NAMES)[keyof typeof PDF_AGENT_TOOL_NAMES];

export interface PdfAgentSessionState {
  documentId: string | null;
  document: ArtifactDocument | null;
  draftTex: string | null;
  templateId: string;
  title: string;
  subtitle?: string;
  author?: string;
  promptSummary: string;
  hasReadTex: boolean;
  hasDirtyDraft: boolean;
  compileAttempts: number;
  maxCompileAttempts: number;
  lastCompileResult: PdfCompileResult | null;
  savedRevision: ArtifactRevision | null;
  assets: Record<string, string>;
}

export interface PdfAgentToolDeps {
  context: AgentExecutionContext<DocumentAgentToolStatus>;
  services: DocumentAgentServices;
  maxCompileAttempts?: number;
  initialDocument?: ArtifactDocument | null;
  initialRevision?: ArtifactRevision | null;
  resolveUploadedPdf?: (reference: string) => Promise<Uint8Array>;
  allowedFileBaseDir?: string;
  assets?: Record<string, string>;
  state?: PdfAgentSessionState;
}

export interface PdfAgentToolset {
  tools: ToolSet;
  toolNames: PdfAgentToolName[];
  state: PdfAgentSessionState;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  charCount: number;
  text: string;
}

export interface ExtractedPdfStructure {
  pageCount: number;
  pages: ExtractedPdfPage[];
  extractedText: string;
  truncated: boolean;
}
