import { Elysia, status, t } from "elysia";
import { streamChat } from "../agents";
import { resolveSession } from "../config/mock-user";
import { BadRequestError } from "../lib/utils";
import { IMAGE_ASPECT_RATIOS, MANUAL_TOOL_NAMES, WEB_SEARCH_MODES } from "../tools";

type IncomingMessage = {
  role?: string;
  content?: unknown;
  parts?: ReadonlyArray<{ type?: string; text?: string }>;
};

function extractUserPrompt(body: {
  prompt?: string;
  messages?: ReadonlyArray<IncomingMessage>;
}): string | null {
  if (typeof body.prompt === "string" && body.prompt.trim()) {
    return body.prompt;
  }

  const messages = body.messages;
  if (!Array.isArray(messages)) return null;

  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg?.role !== "user") continue;

    if (Array.isArray(msg.parts)) {
      const texts: string[] = [];
      for (let j = 0; j < msg.parts.length; j++) {
        const part = msg.parts[j];
        if (part?.type === "text" && typeof part.text === "string" && part.text.trim()) {
          texts.push(part.text);
        }
      }
      if (texts.length) return texts.join("\n");
    }

    if (typeof msg.content === "string" && msg.content.trim()) {
      return msg.content;
    }
  }

  return null;
}

export const chatRoutes = new Elysia({ prefix: "/api" }).post(
  "/chat",
  async ({ body, request }) => {
    const prompt = extractUserPrompt(body);
    if (!prompt) {
      return status(400, { error: 'A non-empty "prompt" or user message in "messages" is required' });
    }

    if (body.mode === "manual" && !body.tool) {
      return status(400, { error: 'Field "tool" is required when mode is "manual"' });
    }

    try {
      return await streamChat({
        prompt,
        tool: body.mode === "manual" ? body.tool : undefined,
        searchMode: body.mode === "manual" ? (body.searchMode ?? "fast") : "turbo",
        imageKey: body.imageKey,
        aspectRatio: body.aspectRatio,
        session: resolveSession({
          userId: body.userId,
          threadId: body.threadId ?? body.id,
        }),
        abortSignal: request.signal,
      });
    } catch (error) {
      if (error instanceof BadRequestError) {
        return status(400, { error: error.message });
      }
      const aborted = request.signal.aborted;
      return status(aborted ? 499 : 502, { error: aborted ? "Request cancelled" : "Chat request failed" });
    }
  },
  {
    body: t.Object({
      prompt: t.Optional(t.String()),
      id: t.Optional(t.String({ minLength: 1 })),
      messages: t.Optional(t.Array(t.Any(), { minItems: 1 })),
      trigger: t.Optional(t.String()),
      messageId: t.Optional(t.String()),
      mode: t.Optional(t.Union([t.Literal("auto"), t.Literal("manual")])),
      tool: t.Optional(t.Union(MANUAL_TOOL_NAMES.map((name) => t.Literal(name)))),
      searchMode: t.Optional(t.Union(WEB_SEARCH_MODES.map((mode) => t.Literal(mode)))),
      imageKey: t.Optional(t.String({ minLength: 1 })),
      aspectRatio: t.Optional(t.Union(IMAGE_ASPECT_RATIOS.map((ratio) => t.Literal(ratio)))),
      threadId: t.Optional(t.String({ minLength: 1 })),
      userId: t.Optional(t.String({ minLength: 1 })),
    }),
  },
);
