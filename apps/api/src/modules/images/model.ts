import { t } from "elysia";

export const ImageAspectRatioSchema = t.Union([
  t.Literal("1:1"),
  t.Literal("16:9"),
  t.Literal("9:16"),
  t.Literal("4:3"),
  t.Literal("3:4"),
]);

export const GenerateImageBodySchema = t.Object({
  prompt: t.String({ minLength: 1, maxLength: 2000 }),
  steps: t.Optional(t.Integer({ minimum: 1, maximum: 8 })),
  aspectRatio: t.Optional(ImageAspectRatioSchema),
  seed: t.Optional(t.Integer({ minimum: 0, maximum: 2_147_483_647 })),
  sourceImageName: t.Optional(t.String({ maxLength: 200 })),
});

export const ImageIdParamsSchema = t.Object({
  id: t.String({ minLength: 1, maxLength: 100 }),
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
