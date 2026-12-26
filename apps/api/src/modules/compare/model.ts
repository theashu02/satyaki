import { t, type Static } from "elysia";
import { UIMessageSchema } from "../../common/ai/ui-messages.js";

const WebSearchModeSchema = t.Union([
  t.Literal("turbo"),
  t.Literal("fast"),
  t.Literal("basic"),
  t.Literal("advanced"),
]);

export const CompareBodySchema = t.Object(
  {
    id: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
    messages: t.Array(UIMessageSchema, { minItems: 1, maxItems: 100 }),
    systemInstruction: t.Optional(t.String({ maxLength: 8_000 })),
    userPrompt: t.Optional(t.String({ minLength: 1 })),
    chatId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
    requestId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
    attachmentIds: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 128 }), { maxItems: 8 })),
    model: t.Optional(t.String({ minLength: 1 })),
    webSearch: t.Optional(t.Boolean()),
    searchQuery: t.Optional(t.String()),
    searchMode: t.Optional(WebSearchModeSchema),
    researchPaper: t.Optional(t.Boolean()),
    researchQuery: t.Optional(t.String({ maxLength: 400 })),
    developerSearch: t.Optional(t.Boolean()),
    developerQuery: t.Optional(t.String({ maxLength: 400 })),
    enabledConnectors: t.Optional(t.Array(t.String({ minLength: 1 }), { maxItems: 16 })),
  },
  { additionalProperties: true },
);

export type CompareInput = Static<typeof CompareBodySchema>;
