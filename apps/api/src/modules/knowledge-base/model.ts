import { t } from "elysia";

export const KnowledgeBaseMessageSchema = t.Object({
  role: t.Union([t.Literal("user"), t.Literal("assistant"), t.Literal("system")]),
  content: t.String({ minLength: 1 }),
});

export const KnowledgeBaseQueryBodySchema = t.Object({
  userId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  folderId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  threadId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  messages: t.Array(KnowledgeBaseMessageSchema, { minItems: 1 }),
  modelId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  enableVision: t.Optional(t.Boolean()),
  retrievalMode: t.Optional(t.Union([t.Literal("hybrid"), t.Literal("outline")])),
});

export const KnowledgeBasePageImageParamsSchema = t.Object({
  docId: t.String({ minLength: 1, maxLength: 128 }),
  page: t.String({ pattern: "^[1-9]\\d{0,4}$" }),
});

export const KnowledgeBasePageImageQuerySchema = t.Object({
  userId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  folderId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
});
