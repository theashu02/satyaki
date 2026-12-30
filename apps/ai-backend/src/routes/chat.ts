import { Elysia, t } from "elysia";
import { runChat } from "../agents";
import { resolveSession } from "../config/mock-user";
import { BadRequestError } from "../lib/utils";
import { IMAGE_ASPECT_RATIOS, MANUAL_TOOL_NAMES, WEB_SEARCH_MODES } from "../tools";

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
        searchMode: body.mode === "manual" ? (body.searchMode ?? "fast") : "turbo",
        imageKey: body.imageKey,
        aspectRatio: body.aspectRatio,
        session: resolveSession(body),
        abortSignal: request.signal,
      });
    } catch (error) {
      if (error instanceof BadRequestError) {
        set.status = 400;
        return { error: error.message };
      }
      set.status = request.signal.aborted ? 499 : 502;
      return { error: request.signal.aborted ? "Request cancelled" : "Chat request failed" };
    }
  },
  {
    body: t.Object({
      prompt: t.String({ pattern: "\\S" }),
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
