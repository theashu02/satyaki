import { t } from "elysia";

export const CompareBodySchema = t.Object({
  prompt: t.String({ minLength: 1 }),
  models: t.Optional(
    t.Array(t.String({ minLength: 1 }), { minItems: 1, maxItems: 3 }),
  ),
  judgeModel: t.Optional(t.String({ minLength: 1 })),
});

export interface CompareInput {
  prompt: string;
  models?: readonly string[];
  judgeModel?: string;
}
