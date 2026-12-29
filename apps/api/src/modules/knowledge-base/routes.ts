import { Elysia } from "elysia";
import type { SatyakiHarness } from "@satyaki/ai";
import {
  getUserDocumentPageImage,
  queryKnowledgeBase,
  type PageImageUrlBuilder,
} from "@satyaki/knowledge-base";
import { notFoundError } from "../../common/errors/app-error.js";
import { getApiPublicUrl } from "../../config/env.js";
import { createAuthPlugin } from "../../plugins/auth.js";
import {
  KnowledgeBasePageImageParamsSchema,
  KnowledgeBasePageImageQuerySchema,
  KnowledgeBaseQueryBodySchema,
} from "./model.js";

export interface KnowledgeBaseRoutesDeps {
  sessionSecret?: string | null;
  aiHarness?: SatyakiHarness;
  query?: typeof queryKnowledgeBase;
  getPageImage?: typeof getUserDocumentPageImage;
}

const firstHeaderToken = (request: Request, name: string) =>
  request.headers.get(name)?.split(",")[0]?.trim();

function resolveRequestOrigin(request: Request): string {
  const requestUrl = new URL(request.url);
  const forwardedHost = firstHeaderToken(request, "x-forwarded-host");
  const forwardedProto = firstHeaderToken(request, "x-forwarded-proto")?.toLowerCase();
  if (!forwardedHost && !forwardedProto) return requestUrl.origin;

  const protocol =
    forwardedProto === "http" || forwardedProto === "https"
      ? `${forwardedProto}:`
      : requestUrl.protocol;
  const host = forwardedHost || requestUrl.host;
  const candidate = URL.parse(`${protocol}//${host}`);
  return candidate && candidate.host === host && !candidate.username && !candidate.password
    ? candidate.origin
    : requestUrl.origin;
}

function createPageImageUrlBuilder(
  request: Request,
  scope: { userId?: string; folderId?: string },
): PageImageUrlBuilder {
  const baseUrl = getApiPublicUrl() ?? resolveRequestOrigin(request);
  const suffix = scope.folderId
    ? `?folderId=${encodeURIComponent(scope.folderId)}`
    : scope.userId
      ? `?userId=${encodeURIComponent(scope.userId)}`
      : "";
  return (docId, page) =>
    `${baseUrl}/api/knowledge-base/documents/${encodeURIComponent(docId)}/pages/${page}/image${suffix}`;
}

export function createKnowledgeBaseRoutes(deps?: KnowledgeBaseRoutesDeps) {
  const runQuery = deps?.query ?? queryKnowledgeBase;
  const fetchPageImage = deps?.getPageImage ?? getUserDocumentPageImage;

  return new Elysia({
    name: "module:knowledge-base",
    prefix: "/knowledge-base",
  })
    .use(createAuthPlugin(deps?.sessionSecret))
    .guard({ requireAuth: true }, (app) =>
      app
        .post(
          "/query",
          async ({ body, request, principal }) => {
            const userId = body.userId ?? principal.ownerId;
            const result = await runQuery({
              ...body,
              userId,
              harness: deps?.aiHarness,
              buildPageImageUrl: createPageImageUrlBuilder(request, {
                userId,
                folderId: body.folderId,
              }),
              abortSignal: request.signal,
            });
            return result.toTextStreamResponse();
          },
          { body: KnowledgeBaseQueryBodySchema },
        )
        .get(
          "/documents/:docId/pages/:page/image",
          async ({ params, query, request, principal }) => {
            const image = await fetchPageImage({
              userId: query.userId ?? principal.ownerId,
              folderId: query.folderId,
              docId: params.docId,
              page: Number(params.page),
              signal: request.signal,
            });
            if (!image) throw notFoundError("Document page image not found.");

            return new Response(new Uint8Array(image.bytes), {
              headers: {
                "Content-Type": image.mimeType,
                "Cache-Control": "private, max-age=3600",
                "X-Content-Type-Options": "nosniff",
              },
            });
          },
          {
            params: KnowledgeBasePageImageParamsSchema,
            query: KnowledgeBasePageImageQuerySchema,
          },
        ),
    );
}
