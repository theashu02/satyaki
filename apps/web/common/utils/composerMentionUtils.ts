import type { McpConnectionPublic } from "@satyaki/types";
import {
  CONNECTOR_MENTIONS,
  type GeminiMentionOption,
  type GeminiToolId,
} from "@/common";

const TRAILING_MENTION_QUERY_RE = /(?:^|\s)@([a-zA-Z0-9 _-]{0,24})$/;

const MANUAL_MENTION_TOOLS: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly toolId: GeminiToolId;
}> = [
  { pattern: /(?:^|\s)@Research[\s-]*Papers?\s$/i, toolId: "research-paper" },
  { pattern: /(?:^|\s)@Developer\s$/i, toolId: "developer-search" },
];

const PRECOMPILED_BASE_MENTIONS = CONNECTOR_MENTIONS.map((item) => {
  const labelLower = item.label.toLowerCase();
  return {
    item,
    labelLower,
    labelCompact: labelLower.replace(/\s+/g, ""),
    categoryLower: item.category.toLowerCase(),
  };
});

function matchesMentionStrings(
  labelLower: string,
  labelCompact: string,
  categoryLower: string,
  query: string,
  compactQuery: string,
): boolean {
  return (
    labelLower.includes(query) ||
    labelCompact.includes(compactQuery) ||
    categoryLower.includes(query)
  );
}

export function filterComposerMentions(params: {
  readonly value: string;
  readonly mentionsDismissed: boolean;
  readonly hasActiveConnectors: boolean;
  readonly liveConnectors: readonly McpConnectionPublic[];
}): GeminiMentionOption[] {
  const { value, mentionsDismissed, hasActiveConnectors, liveConnectors } =
    params;

  if (mentionsDismissed || !value.includes("@")) {
    return [];
  }

  const match = TRAILING_MENTION_QUERY_RE.exec(value);
  const mentionQuery = match?.[1]?.toLowerCase() ?? null;
  if (mentionQuery === null) {
    return [];
  }

  const normalizedQuery = mentionQuery.replace(/\s+/g, "");

  const matched: GeminiMentionOption[] = [];
  for (let i = 0; i < liveConnectors.length; i += 1) {
    const conn = liveConnectors[i]!;
    if (!conn.enabled || conn.status === "disconnected") continue;
    const labelLower = conn.name.toLowerCase();
    if (
      matchesMentionStrings(
        labelLower,
        labelLower.replace(/\s+/g, ""),
        "connector",
        mentionQuery,
        normalizedQuery,
      )
    ) {
      matched.push({
        id: `mcp-${conn.id}`,
        label: conn.name,
        token: `@${conn.name}`,
        category: "Connector",
        description: `Connected MCP server with ${conn.toolCount} tool${conn.toolCount === 1 ? "" : "s"}`,
        connectorId: conn.id,
        providerId: conn.providerId,
      });
    }
  }

  for (let i = 0; i < PRECOMPILED_BASE_MENTIONS.length; i += 1) {
    const entry = PRECOMPILED_BASE_MENTIONS[i]!;
    if (hasActiveConnectors && entry.item.toolId === "web-search") continue;
    if (
      matchesMentionStrings(
        entry.labelLower,
        entry.labelCompact,
        entry.categoryLower,
        mentionQuery,
        normalizedQuery,
      )
    ) {
      matched.push(entry.item);
    }
  }

  return matched;
}

export function applyMentionInsertion(
  currentValue: string,
  token: string,
): string {
  return currentValue.replace(
    TRAILING_MENTION_QUERY_RE,
    (full) => `${full.startsWith(" ") ? " " : ""}${token} `,
  );
}

export function detectManualMentionTool(
  previousValue: string,
  nextValue: string,
): GeminiToolId | null {
  if (nextValue.length <= previousValue.length || !nextValue.includes("@")) {
    return null;
  }
  for (let i = 0; i < MANUAL_MENTION_TOOLS.length; i += 1) {
    const entry = MANUAL_MENTION_TOOLS[i]!;
    if (entry.pattern.test(nextValue) && !entry.pattern.test(previousValue)) {
      return entry.toolId;
    }
  }
  return null;
}
