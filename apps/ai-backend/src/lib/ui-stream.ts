import { toAISdkStream } from "@mastra/ai-sdk";
import type { MastraModelOutput } from "@mastra/core/stream";
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  type InferUIMessageChunk,
  type UIMessage,
  type UIMessageStreamWriter,
} from "ai";

export type UiStreamChunk<
  Metadata,
  UIData extends Record<string, unknown> = Record<string, unknown>,
> = InferUIMessageChunk<UIMessage<Metadata, UIData>>;

export interface AgentStreamResponseOptions<
  Metadata = Record<string, unknown>,
  UIData extends Record<string, unknown> = Record<string, unknown>,
> {
  stream: MastraModelOutput;
  abortSignal?: AbortSignal;
  onError?: (error: unknown) => string;
  metadata?: (chunk: { type: string } & Record<string, unknown>) => Metadata;
  onPart?: (
    chunk: UiStreamChunk<Metadata, UIData>,
    writer: UIMessageStreamWriter<UIMessage<Metadata, UIData>>,
  ) => UiStreamChunk<Metadata, UIData> | void;
  onFinish?: (info: { aborted: boolean }) => void;
}

export function agentStreamResponse<
  Metadata = Record<string, unknown>,
  UIData extends Record<string, unknown> = Record<string, unknown>,
>(options: AgentStreamResponseOptions<Metadata, UIData>): Response {
  const { stream, abortSignal, onError, metadata, onPart, onFinish } = options;
  const formatError =
    onError ?? ((error: unknown) => (error instanceof Error ? error.message : "Stream failed"));

  const uiStream = createUIMessageStream<UIMessage<Metadata, UIData>>({
    onError: formatError,
    execute: async ({ writer }) => {
      for await (const part of toAISdkStream(stream, {
        from: "agent",
        version: "v7",
        sendReasoning: true,
        sendSources: true,
        onError: formatError,
        ...(metadata
          ? {
              messageMetadata: ({ part }: { part: { type: string } & Record<string, unknown> }) =>
                metadata(part),
            }
          : {}),
      })) {
        const chunk = part as UiStreamChunk<Metadata, UIData>;
        writer.write(onPart?.(chunk, writer) ?? chunk);
      }

      const aborted = abortSignal?.aborted ?? false;
      writer.setOutcome(aborted ? { status: "aborted" } : { status: "completed" });
      onFinish?.({ aborted });
    },
  });

  return createUIMessageStreamResponse({ stream: uiStream });
}
