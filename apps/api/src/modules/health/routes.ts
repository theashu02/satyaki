import { Elysia, status } from "elysia";
import { HealthResponseSchema, ReadinessResponseSchema } from "./model.js";

export type CheckOutcome = "ok" | "failed" | "skipped";

export interface HealthRoutesDeps {
  checkValkey?: () => Promise<CheckOutcome>;
  checkDatabase?: () => Promise<CheckOutcome>;
}

async function runCheck(
  fn?: () => Promise<CheckOutcome>,
): Promise<CheckOutcome> {
  if (!fn) return "skipped";
  try {
    return await fn();
  } catch {
    return "failed";
  }
}

export function createHealthRoutes(deps?: HealthRoutesDeps) {
  return new Elysia({ name: "module:health" })
    .get("/health", () => ({ status: "ok" as const }), {
      response: {
        200: HealthResponseSchema,
      },
    })
    .get(
      "/ready",
      async () => {
        const [valkey, database] = await Promise.all([
          runCheck(deps?.checkValkey),
          runCheck(deps?.checkDatabase),
        ]);

        const ready = valkey !== "failed" && database !== "failed";
        const payload = {
          status: ready ? ("ready" as const) : ("not_ready" as const),
          checks: { valkey, database },
        };

        return ready ? payload : status(503, payload);
      },
      {
        response: {
          200: ReadinessResponseSchema,
          503: ReadinessResponseSchema,
        },
      },
    );
}
