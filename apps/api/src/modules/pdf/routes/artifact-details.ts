import { Elysia, t } from "elysia";
import type { PdfArtifactMetadataResponse } from "@satyaki/types";
import { resolvePdfPrincipal } from "../../../common/auth/pdf-session.js";
import type { PdfRoutesDeps } from "../model.js";

export function createPdfArtifactDetailsRoutes(deps: PdfRoutesDeps) {
  const { repo, sessionSecret } = deps;
  return new Elysia({ name: "module:pdf-artifact-details" })
    .get(
      "/artifacts/:id",
      async ({ params, query, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }

        const artifact = await repo.getArtifactById(
          principal.ownerId,
          params.id,
        );
        if (!artifact) {
          set.status = 404;
          return { errorCode: "NOT_FOUND", error: "PDF artifact not found." };
        }

        if (query.chatId && artifact.chatId !== query.chatId) {
          set.status = 404;
          return { errorCode: "NOT_FOUND", error: "PDF artifact not found." };
        }

        const beforeVersion = query.beforeVersion
          ? Number(query.beforeVersion)
          : undefined;
        const limit = query.limit ? Number(query.limit) : 20;

        const page = await repo.listArtifactVersions(
          principal.ownerId,
          artifact.id,
          {
            beforeVersion:
              beforeVersion !== undefined && Number.isInteger(beforeVersion)
                ? beforeVersion
                : undefined,
            limit: Number.isInteger(limit) ? limit : 20,
          },
        );

        const response: PdfArtifactMetadataResponse = {
          artifact: {
            id: artifact.id,
            chatId: artifact.chatId,
            title: artifact.title,
            mode: artifact.mode,
            latestVersion: artifact.latestVersion,
            isSigned: Boolean(artifact.isSigned),
            hasUnsupportedForms: Boolean(artifact.hasUnsupportedForms),
            createdAt: artifact.createdAt,
            updatedAt: artifact.updatedAt,
          },
          versions: page.versions.map((v) => ({
            version: v.version,
            parentVersion: v.parentVersion,
            pageCount: v.pageCount,
            byteLength: v.byteLength,
            sha256: v.sha256,
            changeSummary: v.changeSummary,
            jobId: v.jobId,
            createdAt: v.createdAt,
          })),
          nextCursor: page.nextCursor,
        };

        set.headers["cache-control"] = "private, no-store";
        return response;
      },
      {
        params: t.Object({ id: t.String({ minLength: 1 }) }),
        query: t.Object({
          chatId: t.Optional(t.String()),
          beforeVersion: t.Optional(t.String()),
          limit: t.Optional(t.String()),
        }),
      },
    )
  ;
}
