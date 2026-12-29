import { RequestContext } from "@mastra/core/request-context";
import { Elysia, t } from "elysia";
import { getChatAgent } from "../agents";
import { resolveSession } from "../config/mock-user";
import { dedupeByUrl } from "../lib/utils";
import { withLogging } from "../logger";
import { TOOL_NAMES, type ToolName } from "../tools";
import {
  WEB_SEARCH_MODE_KEY,
  WEB_SEARCH_MODES,
  type WebSearchMode,
} from "../tools/web-search";

type SourceItem = {
  title: string;
  url: string;
  snippet: string;
  [key: string]: unknown;
};

type ChatInput = {
  prompt: string;
  tool?: ToolName;
  searchMode: WebSearchMode;
  session: ReturnType<typeof resolveSession>;
  abortSignal: AbortSignal;
};

function collectSources(
  toolResults: ReadonlyArray<{ payload: { result?: unknown } }>,
): SourceItem[] {
  const items: SourceItem[] = [];
  for (const chunk of toolResults) {
    const out = chunk.payload.result as { results?: SourceItem[] } | undefined;
    if (Array.isArray(out?.results)) items.push(...out.results);
  }
  return dedupeByUrl(items);
}

const runChat = withLogging(
  "chat.run",
  async ({ prompt, tool, searchMode, session, abortSignal }: ChatInput) => {
    const requestContext = new RequestContext();
    requestContext.set(WEB_SEARCH_MODE_KEY, searchMode);

    const MAX_STEPS = 4;
    const result = await getChatAgent().generate(prompt, {
      maxSteps: MAX_STEPS,
      abortSignal,
      requestContext,
      memory: { thread: session.threadId, resource: session.userId },
      ...(tool ? { activeTools: [tool] } : {}),
      prepareStep: ({ stepNumber }) => {
        if (stepNumber >= MAX_STEPS - 1) return { activeTools: [], toolChoice: "none" };
        if (tool && stepNumber === 0) return { toolChoice: { type: "tool", toolName: tool } };
        return { toolChoice: "auto" };
      },
    });

    const toolCalls = result.toolCalls.map((call) => call.payload.toolName);
    const sources = collectSources(result.toolResults);

    return { ...session, mode: tool ? "manual" : "auto", toolCalls, text: result.text, sources };
  },
  ({ tool, searchMode, session }) => ({
    tool: tool ?? "auto",
    ...(tool === "web-search" ? { searchMode } : {}),
    thread: session.threadId,
  }),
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
