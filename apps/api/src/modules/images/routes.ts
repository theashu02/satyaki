import { Elysia } from "elysia";
import type { UIMessage } from "@satyaki/ai";
import { notFoundError } from "../../common/errors/app-error.js";
import { logger } from "../../common/logging/logger.js";
import { createOptionalAuthPlugin } from "../../plugins/auth.js";
import {
  resolveImageAgentDeps,
  runImageAgent,
  type ImageAgentDeps,
} from "./agent.js";
import {
  ImageAgentChatBodySchema,
  ImageChatsQuerySchema,
  ImageIdParamsSchema,
  ImageListQuerySchema,
  ImageSessionParamsSchema,
  ImageTemplateFilenameParamsSchema,
  ImageTemplatesQuerySchema,
} from "./model.js";
import {
  buildImageTemplatesResponse,
  loadImageTemplateAsset,
} from "./templates.js";

export type ImagesRouteDeps = ImageAgentDeps;

const DOWNLOAD_CONTENT_TYPE_EXTENSIONS: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/webp": "webp",
  "image/jpeg": "jpg",
};

function buildDownloadFilename(prompt: string, contentType: string): string {
  const ext = DOWNLOAD_CONTENT_TYPE_EXTENSIONS[contentType] ?? "jpg";
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `satyaki-${slug || "image"}.${ext}`;
}

export function createImagesRoutes(deps: Partial<ImagesRouteDeps> = {}) {
  const resolved = resolveImageAgentDeps(deps);

  return new Elysia({
    name: "module:images",
    prefix: "/images",
  })
    .use(createOptionalAuthPlugin(resolved.sessionSecret))
    .post(
      "/chat",
      ({ body, request }) => {
        const sessionId =
          body.sessionId?.trim() || body.id?.trim() || crypto.randomUUID();
        return runImageAgent({
          sessionId,
          messages: body.messages as unknown as UIMessage[],
          aspectRatio: body.aspectRatio,
          abortSignal: request.signal,
          deps: resolved,
        });
      },
      { body: ImageAgentChatBodySchema },
    )
    .get(
      "/",
      ({ query }) =>
        resolved.chatStore.listImages(resolved.userId, {
          limit: query.limit,
          offset: query.offset,
        }),
      { query: ImageListQuerySchema },
    )
    .get(
      "/templates",
      async ({ query, request, set }) => {
        set.headers["cache-control"] =
          "public, max-age=300, stale-while-revalidate=3600";
        return buildImageTemplatesResponse({
          store: resolved.templateStore,
          category: query.category,
          request,
        });
      },
      { query: ImageTemplatesQuerySchema },
    )
    .get(
      "/templates/:filename",
      async ({ params }) => {
        const asset = await loadImageTemplateAsset(
          params.filename,
          resolved.templateStore,
        );
        if (!asset) {
          throw notFoundError("Image template not found.");
        }
        return new Response(asset.file, {
          headers: {
            "Content-Type": asset.contentType,
            "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
      { params: ImageTemplateFilenameParamsSchema },
    )
    .get(
      "/chats",
      async ({ query }) => ({
        chats: await resolved.chatStore.listSessions(
          resolved.userId,
          query.limit,
        ),
      }),
      { query: ImageChatsQuerySchema },
    )
    .get(
      "/chats/:sessionId",
      async ({ params }) => {
        const session = await resolved.chatStore.getSession(
          resolved.userId,
          params.sessionId,
        );
        if (!session) {
          throw notFoundError("Image chat session not found.");
        }
        return session;
      },
      { params: ImageSessionParamsSchema },
    )
    .delete(
      "/chats/:sessionId",
      async ({ params }) => {
        const deleted = await resolved.chatStore.deleteSession(
          resolved.userId,
          params.sessionId,
        );
        if (!deleted) {
          throw notFoundError("Image chat session not found.");
        }

        const keys = new Set<string>();
        if (deleted.latestImageKey) keys.add(deleted.latestImageKey);
        for (const msg of deleted.messages) {
          if (msg.image?.key) keys.add(msg.image.key);
        }

        await Promise.allSettled(
          [...keys].map((key) =>
            resolved.storage.delete(key).catch((error) => {
              logger.warn("Failed to delete S3 image during chat cleanup", {
                sessionId: params.sessionId,
                key,
                error: error instanceof Error ? error.message : String(error),
              });
            }),
          ),
        );

        return { deleted: true as const, sessionId: params.sessionId };
      },
      { params: ImageSessionParamsSchema },
    )
    .get(
      "/:id",
      async ({ params }) => {
        const record = await resolved.chatStore.getImage(
          resolved.userId,
          params.id,
        );
        if (!record) throw notFoundError("Generated image not found.");
        return record;
      },
      { params: ImageIdParamsSchema },
    )
    .get(
      "/:id/download",
      async ({ params }) => {
        const record = await resolved.chatStore.getImage(
          resolved.userId,
          params.id,
        );
        if (!record) throw notFoundError("Generated image not found.");
        const asset = await resolved.storage.get(record.key);
        if (!asset) throw notFoundError("Image file not found in S3 storage.");
        const contentType = record.contentType || asset.contentType;
        const filename = buildDownloadFilename(record.originalPrompt, contentType);
        return new Response(new Uint8Array(asset.bytes), {
          headers: {
            "Content-Type": contentType,
            "Content-Disposition": `attachment; filename="${filename}"`,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
      { params: ImageIdParamsSchema },
    )
    .delete(
      "/:id",
      async ({ params }) => {
        const removed = await resolved.chatStore.removeImage(
          resolved.userId,
          params.id,
        );
        if (!removed) throw notFoundError("Generated image not found.");
        await resolved.storage.delete(removed.key).catch((error) => {
          logger.warn("Failed to delete image object from S3", {
            imageId: params.id,
            error: error instanceof Error ? error.message : String(error),
          });
        });
        return { deleted: true as const, id: params.id };
      },
      { params: ImageIdParamsSchema },
    );
}
