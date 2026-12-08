import { Elysia } from "elysia";
import { HealthResponseSchema } from "./health.schema.js";

export const healthRoutes = new Elysia({ name: "module:health" }).get(
  "/health",
  () => ({ status: "ok" as const }),
  {
    response: {
      200: HealthResponseSchema,
    },
  },
);
