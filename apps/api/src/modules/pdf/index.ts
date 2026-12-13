import { Elysia } from "elysia";
import { createPdfArtifactDetailsRoutes } from "./routes/artifact-details.js";
import { createPdfArtifactListRoutes } from "./routes/artifacts.js";
import { createPdfFileRoutes } from "./routes/files.js";
import { createPdfJobRoutes } from "./routes/jobs.js";
import { createPdfUploadRoutes } from "./routes/upload.js";
import type { PdfRoutesDeps } from "./model.js";

export type { PdfRoutesDeps } from "./model.js";

export function createPdfRoutes(deps: PdfRoutesDeps) {
  return new Elysia({ name: "module:pdf" })
    .use(createPdfUploadRoutes(deps))
    .use(createPdfJobRoutes(deps))
    .use(createPdfArtifactListRoutes(deps))
    .use(createPdfArtifactDetailsRoutes(deps))
    .use(createPdfFileRoutes(deps));
}
