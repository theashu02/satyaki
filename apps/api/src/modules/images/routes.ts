import { Elysia, sse } from "elysia";
import { resolvePdfPrincipal } from "../../common/auth/pdf-session.js";
import {
  GenerateImageBodySchema,
  ImageIdParamsSchema,
  ImageListQuerySchema,
  ImageTemplatesQuerySchema,
} from "./model.js";
import {
  buildImageDownloadFilename,
  createConcurrencySemaphore,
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

export function createImagesRoutes(deps: Partial<ImagesRouteDeps> = {}) {
  const resolvedDeps = resolveImagesDependencies(deps);
  const acquireSlot = createConcurrencySemaphore(resolvedDeps.maxConcurrency);
  const principalFor = (request: Request) =>
    resolvePdfPrincipal(request, { sessionSecret: resolvedDeps.sessionSecret });

  return new Elysia({
    name: "module:images",
    prefix: "/images",
  })
    .post(
      "/generate",
      ({ body, request, set }) => {
        const principal = principalFor(request);
        if (!principal) {
          set.status = 401;
          return { error: "Authentication required." };
        }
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
      { body: GenerateImageBodySchema },
    )
    .get(
      "/",
      async ({ query, request, set }) => {
        const principal = principalFor(request);
        if (!principal) {
          set.status = 401;
          return { error: "Authentication required." };
        }
        return resolvedDeps.catalog.list(principal.ownerId, {
          limit: query.limit,
          offset: query.offset,
        });
      },
      { query: ImageListQuerySchema },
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
      async ({ params, request, set }) => {
        const principal = principalFor(request);
        if (!principal) {
          set.status = 401;
          return { error: "Authentication required." };
        }
        const record = await resolvedDeps.catalog.get(principal.ownerId, params.id);
        if (!record) {
          set.status = 404;
          return { error: "Generated image not found." };
        }
        return record;
      },
      { params: ImageIdParamsSchema },
    )
    .get(
      "/:id/file",
      async ({ params, request, set }) => {
        const principal = principalFor(request);
        if (!principal) {
          set.status = 401;
          return { error: "Authentication required." };
        }
        const record = await resolvedDeps.catalog.get(principal.ownerId, params.id);
        if (!record) {
          set.status = 404;
          return { error: "Generated image not found." };
        }
        const object = await resolvedDeps.readImage(record.key);
        if (!object) {
          set.status = 404;
          return { error: "Image file not found in storage." };
        }
        return new Response(new Uint8Array(object.bytes), {
          headers: {
            "Content-Type": record.contentType || object.contentType,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
      { params: ImageIdParamsSchema },
    )
    .get(
      "/:id/download",
      async ({ params, request, set }) => {
        const principal = principalFor(request);
        if (!principal) {
          set.status = 401;
          return { error: "Authentication required." };
        }
        const record = await resolvedDeps.catalog.get(principal.ownerId, params.id);
        if (!record) {
          set.status = 404;
          return { error: "Generated image not found." };
        }
        const object = await resolvedDeps.readImage(record.key);
        if (!object) {
          set.status = 404;
          return { error: "Image file not found in storage." };
        }
        const contentType = record.contentType || object.contentType;
        const filename = buildImageDownloadFilename(record.originalPrompt, contentType);
        return new Response(new Uint8Array(object.bytes), {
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
      async ({ params, request, set }) => {
        const principal = principalFor(request);
        if (!principal) {
          set.status = 401;
          return { error: "Authentication required." };
        }
        const removed = await resolvedDeps.catalog.remove(principal.ownerId, params.id);
        if (!removed) {
          set.status = 404;
          return { error: "Generated image not found." };
        }
        await resolvedDeps.deleteImage(removed.key).catch((error) => {
          console.warn(
            "[apps/api] Failed to delete image object from storage.",
            error instanceof Error ? error.message : String(error),
          );
        });
        return { deleted: true, id: params.id };
      },
      { params: ImageIdParamsSchema },
    );
}

export const imagesRoutes = createImagesRoutes();
