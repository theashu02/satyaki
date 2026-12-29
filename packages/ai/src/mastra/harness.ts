import { toAISdkStream } from "@mastra/ai-sdk";
import {
  Agent,
  type AgentExecutionOptions,
  type MastraLanguageModel,
  type ToolsInput,
} from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { RequestContext } from "@mastra/core/request-context";
import { InMemoryStore } from "@mastra/core/storage";
import type { Memory } from "@mastra/memory";
import type { MongoDBStore } from "@mastra/mongodb";
import {
  createTextStreamResponse,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
  type UIMessage,
  type UIMessageStreamWriter,
} from "ai";
import { sanitizeProviderError } from "../common/errors/sanitize-provider-error.js";
import { DEFAULT_CHAT_MODEL, getModel } from "../services/openrouter/index.js";
import {
  createSatyakiMemory,
  resolveAgentMemoryOption,
  type AgentMemoryTarget,
  type CreateSatyakiMemoryOptions,
} from "./memory.js";

export type AgentRuntimeContextValues = {
  model?: LanguageModel;
  modelId?: string;
  disableReasoning?: boolean;
  instructions?: string;
};

export interface SatyakiHarness {
  mastra: Mastra;
  chatAgent: Agent;
  knowledgeBaseAgent: Agent;
  imageAgent: Agent;
  memory: Memory | undefined;
  storage: MongoDBStore | null;
  close(): Promise<void>;
}

const DEFAULT_CHAT_INSTRUCTIONS =
  "You are Satyaki, a helpful, accurate, and concise AI assistant. When user working memory is available, naturally personalize responses using stored facts and update working memory only for durable user preferences, role, or long-term goals—never for ephemeral one-off requests.";

const DEFAULT_KB_INSTRUCTIONS =
  "You are a fast, accurate vectorless RAG assistant. Answer strictly from the user's indexed documents with exact document and page citations.";

const DEFAULT_IMAGE_INSTRUCTIONS =
  "You are a creative AI image generation and editing assistant.";

function resolveDynamicModel({
  requestContext,
}: {
  requestContext: RequestContext<AgentRuntimeContextValues>;
}): MastraLanguageModel {
  const override = requestContext.get("model");
  if (override) return override as unknown as MastraLanguageModel;
  const modelId = requestContext.get("modelId") || DEFAULT_CHAT_MODEL;
  const disableReasoning = Boolean(requestContext.get("disableReasoning"));
  return getModel(modelId, { disableReasoning }) as unknown as MastraLanguageModel;
}

function resolveDynamicInstructions(fallback: string) {
  return ({
    requestContext,
  }: {
    requestContext: RequestContext<AgentRuntimeContextValues>;
  }) => requestContext.get("instructions")?.trim() || fallback;
}

export function createAgentRequestContext(
  values: AgentRuntimeContextValues,
): RequestContext<AgentRuntimeContextValues> {
  const ctx = new RequestContext<AgentRuntimeContextValues>();
  if (values.model) ctx.set("model", values.model);
  if (values.modelId) ctx.set("modelId", values.modelId);
  if (values.disableReasoning !== undefined) {
    ctx.set("disableReasoning", values.disableReasoning);
  }
  if (values.instructions !== undefined) {
    ctx.set("instructions", values.instructions);
  }
  return ctx;
}

export function createSatyakiHarness(
  options: CreateSatyakiMemoryOptions = {},
): SatyakiHarness {
  const memoryBundle = createSatyakiMemory(options);

  const chatAgent = new Agent({
    id: "satyaki-chat",
    name: "Satyaki Chat",
    instructions: resolveDynamicInstructions(DEFAULT_CHAT_INSTRUCTIONS),
    model: resolveDynamicModel,
    memory: memoryBundle.memory,
    defaultOptions: { maxSteps: 10 },
  });

  const knowledgeBaseAgent = new Agent({
    id: "satyaki-kb",
    name: "Satyaki Knowledge Base",
    instructions: resolveDynamicInstructions(DEFAULT_KB_INSTRUCTIONS),
    model: resolveDynamicModel,
    memory: memoryBundle.memory,
    defaultOptions: { maxSteps: 5 },
  });

  const imageAgent = new Agent({
    id: "satyaki-image",
    name: "Satyaki Image",
    instructions: resolveDynamicInstructions(DEFAULT_IMAGE_INSTRUCTIONS),
    model: resolveDynamicModel,
    defaultOptions: { maxSteps: 5 },
  });

  const mastra = new Mastra({
    storage: memoryBundle.storage ?? new InMemoryStore(),
    agents: {
      chat: chatAgent,
      knowledgeBase: knowledgeBaseAgent,
      image: imageAgent,
    },
  });

  return {
    mastra,
    chatAgent,
    knowledgeBaseAgent,
    imageAgent,
    memory: memoryBundle.memory,
    storage: memoryBundle.storage,
    close: () => memoryBundle.close(),
  };
}

let defaultHarness: SatyakiHarness | null = null;

export function getDefaultHarness(): SatyakiHarness {
  defaultHarness ??= createSatyakiHarness();
  return defaultHarness;
}

export async function closeDefaultHarness(): Promise<void> {
  const active = defaultHarness;
  defaultHarness = null;
  await active?.close();
}

export interface StreamAgentToUIOptions {
  agent: Agent;
  messages: ModelMessage[];
  originalMessages?: UIMessage[];
  requestContext: RequestContext<AgentRuntimeContextValues>;
  memory?: Memory;
  memoryTarget?: AgentMemoryTarget;
  tools?: ToolSet;
  toolsetName?: string;
  maxSteps?: number;
  maxOutputTokens?: number;
  prepareStep?: AgentExecutionOptions["prepareStep"];
  abortSignal?: AbortSignal;
  headers?: HeadersInit;
  onFinish?: (event: { text: string }) => Promise<void> | void;
  errorFallback?: string;
  /** Emit custom data parts (search status/results, MCP events) before streaming the agent. Return false to abort streaming. */
  beforeStream?: (writer: UIMessageStreamWriter) => Promise<{
    proceed: boolean;
    messages?: ModelMessage[];
    requestContext?: RequestContext<AgentRuntimeContextValues>;
    tools?: ToolSet;
    maxSteps?: number;
    maxOutputTokens?: number;
    prepareStep?: AgentExecutionOptions["prepareStep"];
  }>;
}

export function streamAgentToUIMessageResponse(
  options: StreamAgentToUIOptions,
): Response {
  const {
    agent,
    originalMessages,
    memory,
    memoryTarget,
    toolsetName = "runtime",
    abortSignal,
    headers,
    onFinish,
    errorFallback = "Unexpected error during chat generation.",
    beforeStream,
  } = options;

  const stream = createUIMessageStream({
    ...(originalMessages ? { originalMessages } : {}),
    onError: (error) => sanitizeProviderError(error, errorFallback),
    execute: async ({ writer }) => {
      const sendStartUpfront = Boolean(beforeStream);
      if (sendStartUpfront) {
        writer.write({ type: "start", messageId: crypto.randomUUID() });
      }

      let runMessages = options.messages;
      let runContext = options.requestContext;
      let runTools = options.tools;
      let runMaxSteps = options.maxSteps;
      let runMaxOutputTokens = options.maxOutputTokens;
      let runPrepareStep = options.prepareStep;

      if (beforeStream) {
        const prepared = await beforeStream(writer);
        if (!prepared.proceed || abortSignal?.aborted) return;
        if (prepared.messages) runMessages = prepared.messages;
        if (prepared.requestContext) runContext = prepared.requestContext;
        if (prepared.tools !== undefined) runTools = prepared.tools;
        if (prepared.maxSteps !== undefined) runMaxSteps = prepared.maxSteps;
        if (prepared.maxOutputTokens !== undefined) {
          runMaxOutputTokens = prepared.maxOutputTokens;
        }
        if (prepared.prepareStep !== undefined) {
          runPrepareStep = prepared.prepareStep;
        }
      }

      const memoryOption = resolveAgentMemoryOption(memory, memoryTarget);

      const agentStream = await agent.stream(runMessages as never, {
        requestContext: runContext,
        ...(memoryOption ? { memory: memoryOption } : {}),
        ...(runTools && Object.keys(runTools).length > 0
          ? { toolsets: { [toolsetName]: runTools as unknown as ToolsInput } }
          : {}),
        ...(runMaxSteps !== undefined ? { maxSteps: runMaxSteps } : {}),
        ...(runMaxOutputTokens !== undefined
          ? { modelSettings: { maxOutputTokens: runMaxOutputTokens } }
          : {}),
        ...(runPrepareStep ? { prepareStep: runPrepareStep } : {}),
        ...(abortSignal ? { abortSignal } : {}),
        onFinish: onFinish
          ? async ({ text }: { text?: string }) => {
              await onFinish({ text: text ?? "" });
            }
          : undefined,
      });

      const uiStream = toAISdkStream(agentStream, {
        from: "agent",
        version: "v7",
        sendStart: !sendStartUpfront,
        onError: (error) => sanitizeProviderError(error, errorFallback),
      });

      writer.merge(uiStream as Parameters<UIMessageStreamWriter["merge"]>[0]);
    },
  });

  return createUIMessageStreamResponse({ stream, headers });
}

export interface StreamAgentToTextOptions {
  agent: Agent;
  messages: ModelMessage[];
  requestContext: RequestContext<AgentRuntimeContextValues>;
  memory?: Memory;
  memoryTarget?: AgentMemoryTarget;
  tools?: ToolSet;
  toolsetName?: string;
  maxSteps?: number;
  abortSignal?: AbortSignal;
  formatError?: (error: unknown) => string;
  onError?: (error: unknown) => void;
}

export async function streamAgentToTextResponse(
  options: StreamAgentToTextOptions,
  init?: ResponseInit,
): Promise<Response> {
  const {
    agent,
    messages,
    requestContext,
    memory,
    memoryTarget,
    tools,
    toolsetName = "runtime",
    maxSteps,
    abortSignal,
    formatError = (error) =>
      sanitizeProviderError(error, "Unable to generate a response right now. Please try again."),
    onError,
  } = options;

  const memoryOption = resolveAgentMemoryOption(memory, memoryTarget);
  const agentStream = await agent.stream(messages as never, {
    requestContext,
    ...(memoryOption ? { memory: memoryOption } : {}),
    ...(tools && Object.keys(tools).length > 0
      ? { toolsets: { [toolsetName]: tools as unknown as ToolsInput } }
      : {}),
    ...(maxSteps !== undefined ? { maxSteps } : {}),
    ...(abortSignal ? { abortSignal } : {}),
    ...(onError ? { onError: ({ error }) => onError(error) } : {}),
  });

  const iterator = agentStream.fullStream[Symbol.asyncIterator]();
  let emittedText = false;

  const stream = new ReadableStream<string>({
    async pull(controller) {
      try {
        while (true) {
          const { done, value: chunk } = await iterator.next();
          if (done) {
            controller.close();
            return;
          }
          if (chunk.type === "text-delta") {
            const text = (chunk as { payload?: { text?: string } }).payload?.text;
            if (text) {
              emittedText = true;
              controller.enqueue(text);
              return;
            }
          } else if (chunk.type === "error" && !emittedText) {
            emittedText = true;
            const err = (chunk as { payload?: { error?: unknown } }).payload?.error;
            controller.enqueue(formatError(err));
            return;
          }
        }
      } catch (error) {
        onError?.(error);
        if (!emittedText) controller.enqueue(formatError(error));
        controller.close();
      }
    },
    cancel: (reason) => iterator.return?.(reason).then(() => {}),
  });

  return createTextStreamResponse({ ...init, stream });
}
