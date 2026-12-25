import { Elysia } from "elysia";
import { queryKnowledgeBase } from "@satyaki/knowledge-base";
import { createAuthPlugin } from "../../plugins/auth.js";
import { KnowledgeBaseQueryBodySchema } from "./model.js";

export interface KnowledgeBaseRoutesDeps {
  sessionSecret?: string | null;
  query?: typeof queryKnowledgeBase;
}

export function createKnowledgeBaseRoutes(deps?: KnowledgeBaseRoutesDeps) {
  const runQuery = deps?.query ?? queryKnowledgeBase;

  return new Elysia({
    name: "module:knowledge-base",
    prefix: "/knowledge-base",
  })
    .use(createAuthPlugin(deps?.sessionSecret))
    .post(
      "/query",
      ({ body, request }) => {
        const result = runQuery({
          folderId: body.folderId,
          messages: body.messages,
          modelId: body.modelId,
          enableVision: body.enableVision,
          abortSignal: request.signal,
        });
        return result.toTextStreamResponse();
      },
      {
        requireAuth: true,
        body: KnowledgeBaseQueryBodySchema,
      },
    );
}
