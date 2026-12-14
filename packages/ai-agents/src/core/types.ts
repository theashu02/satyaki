import type {
  AgentArtifactType,
  ArtifactDocument,
  ArtifactRevision,
  DocumentAgentToolStatus,
  DocumentToolStatusEvent,
  PdfCompileResult,
} from "@satyaki/types";
import type { DocumentRepository, DocumentStorageAdapter } from "@satyaki/db/documents";
import type { ToolSet } from "ai";

export interface AgentStatusEventDetails {
  documentId?: string;
  version?: number;
  title?: string;
  templateId?: string;
  message?: string;
  error?: string;
}

export interface AgentExecutionContext<
  TStatus extends string = DocumentAgentToolStatus,
> {
  documentId?: string;
  conversationId: string;
  userId: string;
  requestId?: string;
  abortSignal?: AbortSignal;
  onStatus?: (
    status: TStatus,
    details?: Partial<Omit<DocumentToolStatusEvent, "status">> &
      AgentStatusEventDetails,
  ) => void;
}

export interface CompilerCompileRequest {
  tex: string;
  assets?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface CompilerHealthResult {
  ok: boolean;
  engine: string;
}

export interface CompilerClient<
  TRequest = CompilerCompileRequest,
  TResult = PdfCompileResult,
> {
  compile(request: TRequest): Promise<TResult>;
  health?(): Promise<CompilerHealthResult>;
}

export interface DocumentAgentServices<
  TCompiler extends CompilerClient = CompilerClient,
> {
  repository: DocumentRepository;
  storage: DocumentStorageAdapter;
  compiler: TCompiler;
}

export interface DocumentAgentRunInput {
  prompt: string;
  templateId?: string;
  title?: string;
  selectedVersion?: number;
}

export interface DocumentAgentRunResult {
  document: ArtifactDocument;
  revision: ArtifactRevision;
  summary: string;
}

export interface DocumentAgentDefinition<
  TType extends AgentArtifactType = AgentArtifactType,
  TStatus extends string = DocumentAgentToolStatus,
  TServices = DocumentAgentServices,
  TTools extends ToolSet = ToolSet,
> {
  readonly type: TType;
  readonly name: string;
  readonly description: string;
  buildSystemPrompt(context: {
    document?: ArtifactDocument | null;
    latestRevision?: ArtifactRevision | null;
  }): string;
  buildTools(
    context: AgentExecutionContext<TStatus>,
    services: TServices,
  ): Promise<TTools> | TTools;
  run?(
    context: AgentExecutionContext<TStatus>,
    services: TServices,
    input: DocumentAgentRunInput,
  ): Promise<DocumentAgentRunResult>;
}
