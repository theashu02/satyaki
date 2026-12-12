import type { WebSearchMode } from "@satyaki/types";
import { t } from "elysia";

const WebSearchModeSchema = t.Union([
  t.Literal("turbo"),
  t.Literal("fast"),
  t.Literal("basic"),
  t.Literal("advanced"),
]);

export const CompareBodySchema = t.Object({
  prompt: t.String({ minLength: 1 }),
  chatId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  requestId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  activeArtifactId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  selectedVersion: t.Optional(t.Integer({ minimum: 1, maximum: 100_000 })),
  pdfMode: t.Optional(t.Boolean()),
  models: t.Optional(
    t.Array(t.String({ minLength: 1 }), { minItems: 1, maxItems: 3 }),
  ),
  judgeModel: t.Optional(t.String({ minLength: 1 })),
  webSearch: t.Optional(t.Boolean()),
  searchQuery: t.Optional(t.String()),
  searchMode: t.Optional(WebSearchModeSchema),
  enabledConnectors: t.Optional(
    t.Array(t.String({ minLength: 1 }), { maxItems: 16 }),
  ),
});

export interface CompareInput {
  prompt: string;
  chatId?: string;
  requestId?: string;
  activeArtifactId?: string;
  selectedVersion?: number;
  pdfMode?: boolean;
  models?: readonly string[];
  judgeModel?: string;
  webSearch?: boolean;
  searchQuery?: string;
  searchMode?: WebSearchMode;
  enabledConnectors?: readonly string[];
}
