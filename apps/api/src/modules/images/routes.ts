import { Elysia, sse } from "elysia";
import { GenerateImageBodySchema } from "./model.js";
import {
  resolveImagesDependencies,
  streamImageEvents,
  type ImagesRouteDeps,
} from "./service.js";

export { GenerateImageBodySchema } from "./model.js";
export type { ImagesRouteDeps } from "./service.js";

export function createImagesRoutes(deps: Partial<ImagesRouteDeps> = {}) {
  const resolvedDeps = resolveImagesDependencies(deps);

  return new Elysia({
    name: "module:images",
    prefix: "/images",
  }).post(
    "/generate",
    async function* ({ body, request }) {
      for await (const event of streamImageEvents({
        prompt: body.prompt,
        steps: body.steps ?? 4,
        requestSignal: request.signal,
        deps: resolvedDeps,
      })) {
        yield sse({ data: event });
      }
    },
    { body: GenerateImageBodySchema },
  );
}

export const imagesRoutes = createImagesRoutes();
