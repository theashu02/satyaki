import { Elysia, t } from "elysia";
import { resolvePdfPrincipal } from "../../../common/auth/pdf-session.js";
import { SAFE_ID_RE, toPublicJobStatus, type PdfRoutesDeps } from "../model.js";

export function createPdfJobRoutes(deps: PdfRoutesDeps) {
  const { repo, sessionSecret } = deps;
  return new Elysia({ name: "module:pdf-jobs" })
    .get(
      "/pdf-jobs/:jobId",
      async ({ params, request, set }) => {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          set.status = 401;
          return { errorCode: "FORBIDDEN", error: "Authentication required." };
        }
        if (!SAFE_ID_RE.test(params.jobId)) {
          set.status = 400;
          return { errorCode: "NOT_FOUND", error: "Invalid job ID." };
        }

        const job = await repo.getJobById(principal.ownerId, params.jobId);
        if (!job) {
          set.status = 404;
          return { errorCode: "NOT_FOUND", error: "PDF job not found." };
        }

        set.headers["cache-control"] = "private, no-store";
        return toPublicJobStatus(job);
      },
      {
        params: t.Object({ jobId: t.String({ minLength: 1 }) }),
      },
    )
  ;
}
