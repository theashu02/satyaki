import { t } from "elysia";

export const HealthResponseSchema = t.Object({
  status: t.Literal("ok"),
});
