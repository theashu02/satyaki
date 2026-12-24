import { t } from "elysia";

export const KnowledgeBaseMessageSchema = t.Object({
  role: t.Union([
    t.Literal("user"),
    t.Literal("assistant"),
    t.Literal("system"),
  ]),
  content: t.String({ minLength: 1 }),
});

export const KnowledgeBaseQueryBodySchema = t.Object({
  folderId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  messages: t.Array(KnowledgeBaseMessageSchema, { minItems: 1 }),
  modelId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  enableVision: t.Optional(t.Boolean()),
});
