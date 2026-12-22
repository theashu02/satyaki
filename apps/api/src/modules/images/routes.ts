import { Elysia, sse } from "elysia";
import { createAuthPlugin } from "../../plugins/auth.js";
import {
  GenerateImageBodySchema,
  ImageIdParamsSchema,
  ImageListQuerySchema,
  ImageTemplatesQuerySchema,
} from "./model.js";
import {
  buildImageDownloadFilename,
  createConcurrencySemaphore,
  deleteAuthorizedImage,
  getAuthorizedImageAsset,
  getAuthorizedImageRecord,
  resolveImagesDependencies,
  streamImageEvents,
  type ImagesRouteDeps,
} from "./service.js";
import { buildImageTemplatesResponse } from "./templates.js";

export {
  GenerateImageBodySchema,
  ImageIdParamsSchema,
  ImageListQuerySchema,
  ImageTemplatesQuerySchema,
} from "./model.js";
export type { ImagesRouteDeps } from "./service.js";

function buildImageBinaryResponse(
  bytes: Uint8Array,
  contentType: string,
  downloadFilename?: string,
): Response {
  const body =
    bytes.buffer instanceof ArrayBuffer
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : new Uint8Array(bytes);
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      ...(downloadFilename
        ? { "Content-Disposition": `attachment; filename="${downloadFilename}"` }
        : {}),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function createImagesRoutes(deps: Partial<ImagesRouteDeps> = {}) {
  const resolvedDeps = resolveImagesDependencies(deps);
  const acquireSlot = createConcurrencySemaphore(resolvedDeps.maxConcurrency);

  return new Elysia({
    name: "module:images",
    prefix: "/images",
  })
    .use(createAuthPlugin(resolvedDeps.sessionSecret))
    .post(
      "/generate",
      ({ body, request, principal }) => {
        return (async function* () {
          for await (const event of streamImageEvents({
            ownerId: principal.ownerId,
            prompt: body.prompt,
            steps: body.steps ?? 4,
            aspectRatio: body.aspectRatio,
            seed: body.seed,
            sourceImageName: body.sourceImageName,
            requestSignal: request.signal,
            deps: resolvedDeps,
            acquireSlot,
          })) {
            yield sse({ data: event });
          }
        })();
      },
      {
        requireAuth: true,
        body: GenerateImageBodySchema,
      },
    )
    .get(
      "/",
      ({ query, principal }) =>
        resolvedDeps.catalog.list(principal.ownerId, {
          limit: query.limit,
          offset: query.offset,
        }),
      {
        requireAuth: true,
        query: ImageListQuerySchema,
      },
    )
    .get(
      "/templates",
      ({ query, set }) => {
        set.headers["cache-control"] =
          "public, max-age=300, stale-while-revalidate=3600";
        return buildImageTemplatesResponse({
          category: query.category,
        });
      },
      { query: ImageTemplatesQuerySchema },
    )
    .get(
      "/:id",
      ({ params, principal }) =>
        getAuthorizedImageRecord(principal.ownerId, params.id, resolvedDeps),
      {
        requireAuth: true,
        params: ImageIdParamsSchema,
      },
    )
    .get(
      "/:id/file",
      async ({ params, principal }) => {
        const asset = await getAuthorizedImageAsset(
          principal.ownerId,
          params.id,
          resolvedDeps,
        );
        return buildImageBinaryResponse(asset.bytes, asset.contentType);
      },
      {
        requireAuth: true,
        params: ImageIdParamsSchema,
      },
    )
    .get(
      "/:id/download",
      async ({ params, principal }) => {
        const asset = await getAuthorizedImageAsset(
          principal.ownerId,
          params.id,
          resolvedDeps,
        );
        const filename = buildImageDownloadFilename(
          asset.record.originalPrompt,
          asset.contentType,
        );
        return buildImageBinaryResponse(
          asset.bytes,
          asset.contentType,
          filename,
        );
      },
      {
        requireAuth: true,
        params: ImageIdParamsSchema,
      },
    )
    .delete(
      "/:id",
      ({ params, principal }) =>
        deleteAuthorizedImage(principal.ownerId, params.id, resolvedDeps),
      {
        requireAuth: true,
        params: ImageIdParamsSchema,
      },
    );
}

export const imagesRoutes = createImagesRoutes();
