import {
  parseJsonEventStream,
  uiMessageChunkSchema,
  type ChatTransport,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { api, unwrapApiError } from "../client";

export type ChatStreamRequestBody = Parameters<typeof api.api.chat.post>[0];
export type ChatStreamExtraBody = Omit<ChatStreamRequestBody, "id" | "chatId" | "messages">;
export type ImageChatStreamRequestBody = Parameters<typeof api.api.images.chat.post>[0];

export type EdenChatStreamRequest =
  | { kind: "chat"; body: ChatStreamRequestBody; headers?: Record<string, string> }
  | { kind: "image"; body: ImageChatStreamRequestBody };

function parseUIMessageStream(response: Response): ReadableStream<UIMessageChunk> {
  if (!response.body) throw new Error("The response body is empty.");

  return parseJsonEventStream({ stream: response.body, schema: uiMessageChunkSchema }).pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        if (!chunk.success) throw chunk.error;
        controller.enqueue(chunk.value);
      },
    }),
  );
}

export function createEdenChatTransport<TMessage extends UIMessage>(
  buildRequest: (params: { chatId: string; messages: TMessage[] }) => EdenChatStreamRequest,
): ChatTransport<TMessage> {
  return {
    resumeStreamIsReplay: true,
    async sendMessages({ chatId, messages, abortSignal }) {
      const req = buildRequest({ chatId, messages });
      const fetchOptions: RequestInit = {
        credentials: "include",
        ...(abortSignal ? { signal: abortSignal } : {}),
      };

      try {
        const res =
          req.kind === "image"
            ? await api.api.images.chat.post(req.body, { fetch: fetchOptions })
            : await api.api.chat.post(req.body, {
                ...(req.headers ? { headers: req.headers } : {}),
                fetch: fetchOptions,
              });
        return parseUIMessageStream(res.response);
      } catch (error) {
        throw unwrapApiError(
          error,
          req.kind === "image" ? "The image generation request failed." : "The chat request failed.",
        );
      }
    },
    reconnectToStream: async () => null,
  };
}