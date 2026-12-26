import { t } from "elysia";
import {
  UIMessagePartSchema,
  UIMessageSchema,
} from "../../common/ai/ui-messages.js";

export { UIMessagePartSchema, UIMessageSchema };

export const ImageAspectRatioSchema = t.Union([
  t.Literal("1:1"),
  t.Literal("16:9"),
  t.Literal("9:16"),
  t.Literal("4:3"),
  t.Literal("3:4"),
]);

export const ImageAgentChatBodySchema = t.Object(
  {
    id: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
    sessionId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
    messages: t.Array(UIMessageSchema, { minItems: 1, maxItems: 100 }),
    aspectRatio: t.Optional(ImageAspectRatioSchema),
  },
  { additionalProperties: true },
);

export const ImageSessionParamsSchema = t.Object({
  sessionId: t.String({ minLength: 1, maxLength: 128 }),
});

export const ImageIdParamsSchema = t.Object({
  id: t.String({ minLength: 1, maxLength: 100 }),
});

export const ImageChatsQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
});

export const ImageListQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0, maximum: 10_000 })),
});

export const ImageTemplateCategorySchema = t.Union([
  t.Literal("featured"),
  t.Literal("restyle"),
  t.Literal("design"),
  t.Literal("visualize"),
  t.Literal("creators"),
]);

export const ImageTemplatesQuerySchema = t.Object({
  category: t.Optional(ImageTemplateCategorySchema),
});

export const ImageTemplateFilenameParamsSchema = t.Object({
  filename: t.String({
    minLength: 5,
    maxLength: 100,
    pattern: "^[a-z0-9-]+\\.(?:jpg|jpeg|png|webp)$",
  }),
});
