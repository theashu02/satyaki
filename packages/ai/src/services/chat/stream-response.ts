import {
  isStepCount,
  streamText,
  type LanguageModel,
  type TextStreamPart,
  type ToolSet,
} from "ai";
import { sleepAbortable } from "../../common/async/linked-timeout.js";

function isRetryableStreamError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    isRetryable?: unknown;
    statusCode?: unknown;
    code?: unknown;
    message?: unknown;
  };
  if (err.isRetryable === true) return true;
  if (
    err.statusCode === 429 ||
    err.statusCode === 502 ||
    err.statusCode === 503 ||
    err.statusCode === 504 ||
    err.code === 429 ||
    err.code === 502 ||
    err.code === 503 ||
    err.code === 504
  ) {
    return true;
  }
  if (typeof err.message === "string") {
    const lower = err.message.toLowerCase();
    return (
      lower.includes("provider returned an empty response") ||
      lower.includes("temporarily rate-limited")
    );
  }
  return false;
}

/** Streams one chat turn, allowing a transient retry only before text or tool execution. */
export async function* streamChatResponse(params: {
  model: LanguageModel;
  prompt: string;
  system?: string;
  maxOutputTokens: number;
  signal: AbortSignal;
  toolPolicy?: {
    tools: ToolSet;
    maxSteps: number;
    requireFirstTool: boolean;
    repairName: (name: string) => string | null;
  };
}): AsyncGenerator<TextStreamPart<ToolSet>> {
  const { model, prompt, system, signal, toolPolicy } = params;
  const attempts = 2;
  let canRetry = true;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    signal.throwIfAborted();
    try {
      const result = streamText({
        model,
        prompt,
        system,
        maxOutputTokens: params.maxOutputTokens,
        abortSignal: signal,
        // fullStream carries failures to the API for redaction and reporting.
        onError: () => {},
        timeout: { totalMs: 180_000 },
        ...(toolPolicy && {
          tools: toolPolicy.tools,
          temperature: 0.2,
          stopWhen: isStepCount(toolPolicy.maxSteps),
          prepareStep: ({ stepNumber }) => ({
            toolChoice:
              stepNumber >= toolPolicy.maxSteps - 1
                ? "none"
                : stepNumber === 0 && toolPolicy.requireFirstTool
                  ? "required"
                  : "auto",
          }),
          experimental_repairToolCall: async ({ toolCall }) => {
            const matched = toolPolicy.repairName(toolCall.toolName);
            return matched && matched !== toolCall.toolName
              ? { ...toolCall, toolName: matched }
              : null;
          },
        }),
      });
      for await (const part of result.fullStream) {
        if (
          part.type === "tool-call" ||
          (part.type === "text-delta" && part.text)
        )
          canRetry = false;
        if (
          part.type === "error" &&
          canRetry &&
          attempt < attempts &&
          isRetryableStreamError(part.error)
        )
          throw part.error;
        yield part;
      }
      return;
    } catch (error) {
      if (
        !canRetry ||
        signal.aborted ||
        attempt === attempts ||
        !isRetryableStreamError(error)
      )
        throw error;
      await sleepAbortable(350, signal);
    }
  }
}
