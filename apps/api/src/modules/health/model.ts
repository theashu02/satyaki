import { t } from "elysia";

export const HealthResponseSchema = t.Object({
  status: t.Literal("ok"),
});

export const DependencyCheckStatusSchema = t.Union([
  t.Literal("ok"),
  t.Literal("failed"),
  t.Literal("skipped"),
]);

export const ReadinessResponseSchema = t.Object({
  status: t.Union([t.Literal("ready"), t.Literal("not_ready")]),
  checks: t.Object({
    valkey: DependencyCheckStatusSchema,
    database: DependencyCheckStatusSchema,
  }),
});
