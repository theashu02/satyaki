import { Mastra } from "@mastra/core";
import { type UIMessage } from "ai";
import { getMongoStore } from "../db";
import { BadRequestError } from "../lib/utils";
import { agentStreamResponse } from "../lib/ui-stream";
import { logger } from "../logger";
import {
  extractToolStepArtifact,
  prepareToolRuntime,
  type ImageArtifact,
  type ImageAspectRatio,
  type ManualToolName,
  type SourceArtifact,
  type WebSearchMode,
} from "../tools";
import { chatAgent, FAST_WRAPUP_KEY } from "./chat.agent";

const MAX_STEPS = 4;
const chatLog = logger.scoped("chat");

export type ChatMessageMetadata = {
  userId: string;
  threadId: string;
  mode: "auto" | "manual";
  toolCalls?: string[];
};

export type ChatUIDataTypes = {
  sources: SourceArtifact[];
  images: ImageArtifact[];
};

export type ChatUIMessage = UIMessage<ChatMessageMetadata, ChatUIDataTypes>;

let mastra: Mastra | null = null;

export function getChatAgent() {
  mastra ??= new Mastra({ agents: { chatAgent }, storage: getMongoStore(), logger });
  return mastra.getAgent("chatAgent");
}

export interface StreamChatParams {
  prompt: string;
  tool?: ManualToolName;
  searchMode: WebSearchMode;
  imageKey?: string;
  aspectRatio?: ImageAspectRatio;
  session: { userId: string; threadId: string };
  abortSignal: AbortSignal;
}

function formatStreamError(error: unknown): string {
  if (error instanceof BadRequestError) return error.message;
  return "Chat generation failed";
}

export async function streamChat({
  prompt,
  tool,
  searchMode,
  imageKey,
  aspectRatio,
  session,
  abortSignal,
}: StreamChatParams): Promise<Response> {
  // Validate imageKey ownership and prepare RequestContext before opening the SSE stream
  const { requestContext, systemHint } = await prepareToolRuntime({
    session,
    searchMode,
    imageKey,
    aspectRatio,
  });

  const mode = tool ? ("manual" as const) : ("auto" as const);
  const startedAt = performance.now();
  const logMeta = {
    tool: tool ?? "auto",
    ...(tool === "web-search" ? { searchMode } : {}),
    ...(imageKey ? { imageKey } : {}),
    thread: session.threadId,
  };

  const output = await getChatAgent().stream(prompt, {
    maxSteps: MAX_STEPS,
    abortSignal,
    requestContext,
    ...(systemHint ? { system: systemHint } : {}),
    memory: { thread: session.threadId, resource: session.userId },
    ...(tool ? { activeTools: [tool] } : {}),
    prepareStep: ({ stepNumber, steps }) => {
      const lastStep = steps[steps.length - 1];
      const imageFinished = lastStep?.toolCalls?.some(
        (call) =>
          call.toolName === "image" ||
          (call as { payload?: { toolName?: string } }).payload?.toolName === "image",
      );

      if (imageFinished) {
        requestContext.set(FAST_WRAPUP_KEY, true);
        return { activeTools: [], toolChoice: "none" };
      }
      if (stepNumber >= MAX_STEPS - 1) {
        return { activeTools: [], toolChoice: "none" };
      }
      if (tool && stepNumber === 0) {
        return { toolChoice: { type: "tool", toolName: tool } };
      }
      return { toolChoice: "auto" };
    },
  });

  const toolCalls: string[] = [];
  const toolNames = new Map<string, string>();
  const sources: SourceArtifact[] = [];
  const images: ImageArtifact[] = [];
  const seenSourceUrls = new Set<string>();

  return agentStreamResponse<ChatMessageMetadata, ChatUIDataTypes>({
    stream: output,
    abortSignal,
    onError: formatStreamError,
    metadata: (chunk) => ({
      userId: session.userId,
      threadId: session.threadId,
      mode,
      ...(chunk.type === "finish" && toolCalls.length ? { toolCalls } : {}),
    }),
    onPart: (chunk, writer) => {
      if (chunk.type === "tool-input-available") {
        toolNames.set(chunk.toolCallId, chunk.toolName);
        toolCalls.push(chunk.toolName);
        return;
      }
      if (chunk.type !== "tool-output-available") return;

      // Keep tool output on the wire stable and strip bulky fields the UI does not render
      const {
        uiOutput,
        sources: stepSources,
        image,
      } = extractToolStepArtifact(toolNames.get(chunk.toolCallId), chunk.output);

      let addedSource = false;
      for (const src of stepSources) {
        const url = src.url.trim();
        if (!url || seenSourceUrls.has(url)) continue;
        seenSourceUrls.add(url);
        sources.push(src);
        addedSource = true;
      }

      if (addedSource) {
        writer.write({ type: "data-sources", id: "sources", data: sources });
      }
      if (image) {
        images.push(image);
        writer.write({ type: "data-images", id: "images", data: images });
      }

      return { ...chunk, output: uiOutput };
    },
    onFinish: ({ aborted }) => {
      const durationMs = Math.round(performance.now() - startedAt);
      if (aborted) {
        chatLog.warn("stream aborted", { ...logMeta, durationMs });
        return;
      }
      chatLog.ok(`stream (${(durationMs / 1000).toFixed(2)}s)`, {
        ...logMeta,
        ...(toolCalls.length ? { toolCalls } : {}),
      });
    },
  });
}
