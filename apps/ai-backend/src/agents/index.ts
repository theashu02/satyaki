import { Mastra } from "@mastra/core";
import { getMongoStore } from "../db";
import { logger, withLogging } from "../logger";
import {
  collectToolArtifacts,
  prepareToolRuntime,
  type ImageAspectRatio,
  type ManualToolName,
  type WebSearchMode,
} from "../tools";
import { chatAgent, FAST_WRAPUP_KEY } from "./chat.agent";

const MAX_STEPS = 4;

let mastra: Mastra | null = null;

export function getChatAgent() {
  mastra ??= new Mastra({ agents: { chatAgent }, storage: getMongoStore(), logger });
  return mastra.getAgent("chatAgent");
}

export interface RunChatParams {
  prompt: string;
  tool?: ManualToolName;
  searchMode: WebSearchMode;
  imageKey?: string;
  aspectRatio?: ImageAspectRatio;
  session: { userId: string; threadId: string };
  abortSignal: AbortSignal;
}

export const runChat = withLogging(
  "chat.run",
  async ({
    prompt,
    tool,
    searchMode,
    imageKey,
    aspectRatio,
    session,
    abortSignal,
  }: RunChatParams) => {
    const { requestContext, systemHint } = await prepareToolRuntime({
      session,
      searchMode,
      imageKey,
      aspectRatio,
    });

    const result = await getChatAgent().generate(prompt, {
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

    const toolCalls = result.toolCalls.map((call) => call.payload.toolName);
    const { sources, images } = collectToolArtifacts(result.toolResults);

    return {
      ...session,
      mode: tool ? ("manual" as const) : ("auto" as const),
      toolCalls,
      text: result.text,
      sources,
      ...(images.length > 0 ? { images } : {}),
    };
  },
  ({ tool, searchMode, imageKey, session }) => ({
    tool: tool ?? "auto",
    ...(tool === "web-search" ? { searchMode } : {}),
    ...(imageKey ? { imageKey } : {}),
    thread: session.threadId,
  }),
);
