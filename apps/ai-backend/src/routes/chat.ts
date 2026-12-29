import { RequestContext } from "@mastra/core/request-context";
import { Elysia, t } from "elysia";
import { getChatAgent } from "../agents";
import { resolveSession } from "../config/mock-user";
import { withLogging } from "../logger";
import { TOOL_NAMES, type ToolName } from "../tools";
import {
  WEB_SEARCH_MODE_KEY,
  WEB_SEARCH_MODES,
  type WebSearchOutput,
  type WebSearchMode,
} from "../tools/web-search";

type ChatInput = {
  prompt: string;
  tool?: ToolName;
  searchMode: WebSearchMode;
  session: ReturnType<typeof resolveSession>;
  abortSignal: AbortSignal;
};

const runChat = withLogging(
  "chat.run",
  async ({ prompt, tool, searchMode, session, abortSignal }: ChatInput) => {
    const requestContext = new RequestContext();
    requestContext.set(WEB_SEARCH_MODE_KEY, searchMode);

    const result = await getChatAgent().generate(prompt, {
      maxSteps: 5,
      abortSignal,
      requestContext,
      memory: { thread: session.threadId, resource: session.userId },
      ...(tool && {
        activeTools: [tool],
        prepareStep: ({ stepNumber }) => ({
          toolChoice: stepNumber === 0 ? { type: "tool", toolName: tool } : "none",
        }),
      }),
    });

    const toolCalls = result.toolCalls.map((call) => call.payload.toolName);
    const sources = result.toolResults
      .filter((r) => r.payload.toolName === "web-search")
      .flatMap((r) => (r.payload.result as WebSearchOutput).results);

    return { ...session, mode: tool ? "manual" : "auto", toolCalls, text: result.text, sources };
  },
  ({ tool, searchMode, session }) => ({ tool: tool ?? "auto", searchMode, thread: session.threadId }),
);

export const chatRoutes = new Elysia({ prefix: "/api" }).post(
  "/chat",
  async ({ body, request, set }) => {
    if (body.mode === "manual" && !body.tool) {
      set.status = 400;
      return { error: 'Field "tool" is required when mode is "manual"' };
    }

    try {
      return await runChat({
        prompt: body.prompt,
        tool: body.mode === "manual" ? body.tool : undefined,
        searchMode: body.mode === "manual" ? (body.searchMode ?? "fast") : "fast",
        session: resolveSession(body),
        abortSignal: request.signal,
      });
    } catch {
      set.status = request.signal.aborted ? 499 : 502;
      return { error: request.signal.aborted ? "Request cancelled" : "Chat request failed" };
    }
  },
  {
    body: t.Object({
      prompt: t.String({ pattern: "\\S" }),
      mode: t.Optional(t.Union([t.Literal("auto"), t.Literal("manual")])),
      tool: t.Optional(t.Union(TOOL_NAMES.map((name) => t.Literal(name)))),
      searchMode: t.Optional(t.Union(WEB_SEARCH_MODES.map((mode) => t.Literal(mode)))),
      threadId: t.Optional(t.String({ minLength: 1 })),
      userId: t.Optional(t.String({ minLength: 1 })),
    }),
  },
);
