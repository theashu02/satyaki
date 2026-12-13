import { Elysia, t } from "elysia";
import { resolvePdfPrincipal } from "../../../common/auth/pdf-session.js";
import { SAFE_ID_RE, type PdfRoutesDeps } from "../model.js";

export function createPdfArtifactListRoutes(deps: PdfRoutesDeps) {
  const { repo, sessionSecret } = deps;
  return new Elysia({ name: "module:pdf-artifacts" })
    .get(
      "/artifacts",
      async ({ query, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }
        const chatId = query.chatId?.trim() ?? "";
        if (!chatId || !SAFE_ID_RE.test(chatId)) {
          set.status = 400;
          return { errorCode: "FORBIDDEN", error: "Valid chatId is required." };
        }

        const artifacts = await repo.listArtifactsForChat(
          principal.ownerId,
          chatId,
          50,
        );
        set.headers["cache-control"] = "private, no-store";
        return {
          artifacts: artifacts.map((a) => ({
            id: a.id,
            chatId: a.chatId,
            title: a.title,
            mode: a.mode,
            latestVersion: a.latestVersion,
            isSigned: Boolean(a.isSigned),
            hasUnsupportedForms: Boolean(a.hasUnsupportedForms),
            createdAt: a.createdAt,
            updatedAt: a.updatedAt,
          })),
        };
      },
      {
        query: t.Object({
          chatId: t.String({ minLength: 1 }),
        }),
      },
    )
  ;
}
