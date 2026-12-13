import { t } from "elysia";

export const GenerateImageBodySchema = t.Object({
  prompt: t.String({ minLength: 1, maxLength: 2000 }),
  steps: t.Optional(t.Integer({ minimum: 1, maximum: 8 })),
});
