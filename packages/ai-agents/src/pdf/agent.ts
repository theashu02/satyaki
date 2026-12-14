import { DEFAULT_CHAT_MODEL, getModel } from "@satyaki/ai";
import {
  createDocumentRepositoryFromEnv,
  createDocumentStorageFromEnv,
  getArtifactDocumentById,
  getLatestRevision,
  getRevisionByVersion,
} from "@satyaki/db/documents";
import type {
  ArtifactDocument,
  ArtifactRevision,
  DocumentAgentToolStatus,
  PdfCompileResult,
} from "@satyaki/types";
import {
  generateText,
  stepCountIs,
  streamText,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
} from "ai";
import type {
  AgentExecutionContext,
  DocumentAgentDefinition,
  DocumentAgentRunInput,
  DocumentAgentRunResult,
  DocumentAgentServices,
} from "../core/types.js";
import { buildPdfAgentSystemPrompt } from "./prompt.js";
import type { PdfLatexTemplate } from "./templates/index.js";
import {
  createPdfAgentSessionState,
  createPdfAgentTools,
  PDF_AGENT_TOOL_NAMES,
  type PdfAgentSessionState,
  type PdfAgentToolName,
} from "./tools.js";
import { createLatexCompilerClientFromEnv } from "./utils/compiler-client.js";

const DEFAULT_MAX_STEPS = 12;
const HARD_MAX_COMPILE_ATTEMPTS = 3;

export interface CreatePdfAgentOptions {
  model?: LanguageModel | string;
  services?: Partial<DocumentAgentServices>;
  maxCompileAttempts?: number;
  maxSteps?: number;
  templates?: readonly PdfLatexTemplate[];
  resolveUploadedPdf?: (reference: string) => Promise<Uint8Array>;
  allowedFileBaseDir?: string;
}

export interface PdfAgentTurnInput extends DocumentAgentRunInput {
  model?: LanguageModel | string;
  messages?: ModelMessage[];
  assets?: Record<string, string>;
}

export interface PdfAgentGenerateResult {
  text: string;
  document: ArtifactDocument | null;
  revision: ArtifactRevision | null;
  compileAttempts: number;
  lastCompileResult: PdfCompileResult | null;
  stepsCount: number;
  state: PdfAgentSessionState;
}

export interface PdfAgentStreamResult {
  stream: ReturnType<typeof streamText>;
  state: PdfAgentSessionState;
}

export interface PdfAgent
  extends DocumentAgentDefinition<
    "pdf",
    DocumentAgentToolStatus,
    DocumentAgentServices,
    ToolSet
  > {
  generate(
    context: AgentExecutionContext<DocumentAgentToolStatus>,
    input: PdfAgentTurnInput,
    overrideServices?: Partial<DocumentAgentServices>,
  ): Promise<PdfAgentGenerateResult>;
  stream(
    context: AgentExecutionContext<DocumentAgentToolStatus>,
    input: PdfAgentTurnInput,
    overrideServices?: Partial<DocumentAgentServices>,
  ): Promise<PdfAgentStreamResult>;
}

function resolveModel(
  turnModel?: LanguageModel | string,
  defaultModel?: LanguageModel | string,
): LanguageModel {
  const chosen = turnModel ?? defaultModel ?? DEFAULT_CHAT_MODEL;
  return typeof chosen === "string" ? getModel(chosen) : chosen;
}

function resolveServices(
  base?: Partial<DocumentAgentServices>,
  override?: Partial<DocumentAgentServices>,
): DocumentAgentServices {
  return {
    repository:
      override?.repository ??
      base?.repository ??
      createDocumentRepositoryFromEnv(),
    storage:
      override?.storage ??
      base?.storage ??
      createDocumentStorageFromEnv(),
    compiler:
      override?.compiler ??
      base?.compiler ??
      createLatexCompilerClientFromEnv(),
  };
}

async function prepareAgentTurn(params: {
  context: AgentExecutionContext<DocumentAgentToolStatus>;
  services: DocumentAgentServices;
  input: PdfAgentTurnInput;
  maxCompileAttempts: number;
  templates?: readonly PdfLatexTemplate[];
  resolveUploadedPdf?: (reference: string) => Promise<Uint8Array>;
  allowedFileBaseDir?: string;
}) {
  const { context, services, input } = params;
  let initialDocument: ArtifactDocument | null = null;
  let initialRevision: ArtifactRevision | null = null;

  if (context.documentId) {
    const doc = await getArtifactDocumentById(
      services.repository,
      context.documentId,
      { userId: context.userId },
    );
    if (!doc || doc.conversationId !== context.conversationId) {
      throw new Error(
        `Document "${context.documentId}" was not found in this conversation.`,
      );
    }
    initialDocument = doc;
    initialRevision =
      input.selectedVersion !== undefined
        ? await getRevisionByVersion(
            services.repository,
            doc.id,
            input.selectedVersion,
            { userId: context.userId },
          )
        : await getLatestRevision(services.repository, doc.id, {
            userId: context.userId,
          });
  }

  const state = createPdfAgentSessionState({
    documentId: context.documentId,
    initialDocument,
    initialRevision,
    maxCompileAttempts: params.maxCompileAttempts,
    assets: input.assets,
  });

  if (input.title && !initialDocument) {
    state.title = input.title;
  }
  if (input.templateId && !initialDocument) {
    state.templateId = input.templateId;
  }

  const toolset = createPdfAgentTools({
    context,
    services,
    maxCompileAttempts: params.maxCompileAttempts,
    initialDocument,
    initialRevision,
    resolveUploadedPdf: params.resolveUploadedPdf,
    allowedFileBaseDir: params.allowedFileBaseDir,
    assets: input.assets,
    state,
  });

  const system = buildPdfAgentSystemPrompt({
    document: initialDocument,
    latestRevision: initialRevision,
    templates: params.templates,
    maxCompileAttempts: params.maxCompileAttempts,
  });

  return { toolset, state, system };
}

export function createPdfAgent(options?: CreatePdfAgentOptions): PdfAgent {
  const maxCompileAttempts = Math.max(
    1,
    Math.min(
      options?.maxCompileAttempts ?? HARD_MAX_COMPILE_ATTEMPTS,
      HARD_MAX_COMPILE_ATTEMPTS,
    ),
  );
  const maxSteps = Math.max(2, options?.maxSteps ?? DEFAULT_MAX_STEPS);
  const allToolNames = Object.values(PDF_AGENT_TOOL_NAMES) as PdfAgentToolName[];
  const nonCompileToolNames = allToolNames.filter(
    (name) => name !== PDF_AGENT_TOOL_NAMES.compilePdf,
  );

  const buildPrepareStep =
    (state: PdfAgentSessionState) =>
    ({ stepNumber }: { stepNumber: number }) => {
      if (stepNumber >= maxSteps - 1) {
        return { toolChoice: "none" as const };
      }
      if (state.compileAttempts >= state.maxCompileAttempts) {
        return {
          activeTools: nonCompileToolNames,
          toolChoice: "auto" as const,
        };
      }
      return {
        activeTools: allToolNames,
        toolChoice: "auto" as const,
      };
    };

  return {
    type: "pdf",
    name: "pdf-latex-agent",
    description:
      "Creates, edits, and repairs LuaLaTeX PDF documents using locked templates and a bounded compile-fix loop.",

    buildSystemPrompt(context) {
      return buildPdfAgentSystemPrompt({
        document: context.document,
        latestRevision: context.latestRevision,
        templates: options?.templates,
        maxCompileAttempts,
      });
    },

    buildTools(context, services) {
      return createPdfAgentTools({
        context,
        services,
        maxCompileAttempts,
        resolveUploadedPdf: options?.resolveUploadedPdf,
        allowedFileBaseDir: options?.allowedFileBaseDir,
      }).tools;
    },

    async generate(context, input, overrideServices) {
      const services = resolveServices(options?.services, overrideServices);
      const model = resolveModel(input.model, options?.model);
      const { toolset, state, system } = await prepareAgentTurn({
        context,
        services,
        input,
        maxCompileAttempts,
        templates: options?.templates,
        resolveUploadedPdf: options?.resolveUploadedPdf,
        allowedFileBaseDir: options?.allowedFileBaseDir,
      });

      try {
        const result = await generateText({
          model,
          system,
          ...(input.messages && input.messages.length > 0
            ? { messages: input.messages }
            : { prompt: input.prompt }),
          tools: toolset.tools,
          temperature: 0.2,
          stopWhen: stepCountIs(maxSteps),
          prepareStep: buildPrepareStep(state),
          abortSignal: context.abortSignal,
        });

        return {
          text: result.text,
          document: state.document,
          revision: state.savedRevision,
          compileAttempts: state.compileAttempts,
          lastCompileResult: state.lastCompileResult,
          stepsCount: result.steps.length,
          state,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "PDF agent execution failed.";
        context.onStatus?.("failed", {
          artifactType: "pdf",
          documentId: state.documentId ?? context.documentId,
          error: message,
        });
        throw error;
      }
    },

    async stream(context, input, overrideServices) {
      const services = resolveServices(options?.services, overrideServices);
      const model = resolveModel(input.model, options?.model);
      const { toolset, state, system } = await prepareAgentTurn({
        context,
        services,
        input,
        maxCompileAttempts,
        templates: options?.templates,
        resolveUploadedPdf: options?.resolveUploadedPdf,
        allowedFileBaseDir: options?.allowedFileBaseDir,
      });

      const stream = streamText({
        model,
        system,
        ...(input.messages && input.messages.length > 0
          ? { messages: input.messages }
          : { prompt: input.prompt }),
        tools: toolset.tools,
        temperature: 0.2,
        stopWhen: stepCountIs(maxSteps),
        prepareStep: buildPrepareStep(state),
        abortSignal: context.abortSignal,
      });

      return { stream, state };
    },

    async run(context, services, input): Promise<DocumentAgentRunResult> {
      const result = await this.generate(context, input, services);
      if (!result.document || !result.revision) {
        throw new Error(
          result.lastCompileResult && !result.lastCompileResult.ok
            ? (result.lastCompileResult.errors[0]?.message ??
              "PDF agent failed to compile a valid revision.")
            : "PDF agent finished without producing a compiled revision.",
        );
      }
      return {
        document: result.document,
        revision: result.revision,
        summary: result.text,
      };
    },
  };
}
