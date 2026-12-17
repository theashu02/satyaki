import { t, type Static } from "elysia";

const WebSearchModeSchema = t.Union([
  t.Literal("turbo"),
  t.Literal("fast"),
  t.Literal("basic"),
  t.Literal("advanced"),
]);

const ChatAgentModeSchema = t.Union([t.Literal("auto"), t.Literal("pdf")]);

export const CompareBodySchema = t.Object({
  prompt: t.String({ minLength: 1 }),
  userPrompt: t.Optional(t.String({ minLength: 1 })),
  chatId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  requestId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  activeArtifactId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  selectedVersion: t.Optional(t.Integer({ minimum: 1, maximum: 100_000 })),
  pdfMode: t.Optional(t.Boolean()),
  agentMode: t.Optional(ChatAgentModeSchema),
  attachmentIds: t.Optional(
    t.Array(t.String({ minLength: 1, maxLength: 128 }), { maxItems: 8 }),
  ),
  model: t.Optional(t.String({ minLength: 1 })),
  webSearch: t.Optional(t.Boolean()),
  searchQuery: t.Optional(t.String()),
  searchMode: t.Optional(WebSearchModeSchema),
  enabledConnectors: t.Optional(
    t.Array(t.String({ minLength: 1 }), { maxItems: 16 }),
  ),
});

export type CompareInput = Static<typeof CompareBodySchema>;
