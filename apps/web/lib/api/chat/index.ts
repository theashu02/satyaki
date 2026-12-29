import {
  APICallError,
  DefaultChatTransport,
  TextStreamChatTransport,
  type ChatTransport,
  type UIMessage,
} from "ai";
import { API_URL, type api, unwrapApiError } from "../client";

export type ChatStreamRequestBody = Parameters<typeof api.api.chat.post>[0];
export type ChatStreamExtraBody = Omit<ChatStreamRequestBody, "id" | "chatId" | "messages">;
export type ImageChatStreamRequestBody = Parameters<typeof api.api.images.chat.post>[0];
export type KnowledgeBaseQueryRequestBody = Parameters<
  (typeof api.api)["knowledge-base"]["query"]["post"]
>[0];

export type EdenChatStreamRequest =
  | { kind: "chat"; body: ChatStreamRequestBody; headers?: Record<string, string> }
  | { kind: "image"; body: ImageChatStreamRequestBody }
  | { kind: "knowledge-base"; body: KnowledgeBaseQueryRequestBody };

const STREAM_ENDPOINTS = {
  chat: {
    path: "/api/chat",
    fallbackError: "The chat request failed.",
    Transport: DefaultChatTransport,
  },
  image: {
    path: "/api/images/chat",
    fallbackError: "The image generation request failed.",
    Transport: DefaultChatTransport,
  },
  "knowledge-base": {
    path: "/api/knowledge-base/query",
    fallbackError: "The knowledge base query failed.",
    Transport: TextStreamChatTransport,
  },
} as const;

function unwrapTransportError(error: unknown, fallback: string): Error {
  if (!APICallError.isInstance(error)) return unwrapApiError(error, fallback);
  const body = error.responseBody?.trim();
  if (!body) return new Error(fallback);
  try {
    const json = JSON.parse(body) as { error?: unknown };
    return new Error(typeof json.error === "string" && json.error ? json.error : fallback);
  } catch {
    return new Error(body);
  }
}

export function createEdenChatTransport<TMessage extends UIMessage>(
  buildRequest: (params: { chatId: string; messages: TMessage[] }) => EdenChatStreamRequest,
): ChatTransport<TMessage> {
  return {
    resumeStreamIsReplay: true,
    async sendMessages(options) {
      const req = buildRequest({ chatId: options.chatId, messages: options.messages });
      const { path, fallbackError, Transport } = STREAM_ENDPOINTS[req.kind];

      try {
        const transport = new Transport<TMessage>({
          api: `${API_URL}${path}`,
          credentials: "include",
          prepareSendMessagesRequest: () => ({
            body: req.body,
            ...(req.kind === "chat" && req.headers ? { headers: req.headers } : {}),
          }),
        });
        return await transport.sendMessages(options);
      } catch (error) {
        throw unwrapTransportError(error, fallbackError);
      }
    },
    reconnectToStream: async () => null,
  };
}
