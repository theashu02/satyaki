import type { McpConnectionPublic } from "@satyaki/types";
import { CONNECTOR_MENTIONS, type GeminiMentionOption } from "@/common";

const TRAILING_MENTION_QUERY_RE = /(?:^|\s)@([a-zA-Z0-9 _-]{0,24})$/;
const MANUAL_RESEARCH_COMPLETION_RE = /(?:^|\s)@Research\s+Papers?\s$/i;

function matchesMention(
  item: GeminiMentionOption,
  query: string,
  compactQuery: string,
): boolean {
  const label = item.label.toLowerCase();
  return (
    label.includes(query) ||
    label.replace(/\s+/g, "").includes(compactQuery) ||
    item.category.toLowerCase().includes(query)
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
  for (const conn of liveConnectors) {
    if (!conn.enabled || conn.status === "disconnected") continue;
    const option: GeminiMentionOption = {
      id: `mcp-${conn.id}`,
      label: conn.name,
      token: `@${conn.name}`,
      category: "Connector",
      description: `Connected MCP server with ${conn.toolCount} tool${conn.toolCount === 1 ? "" : "s"}`,
      connectorId: conn.id,
      providerId: conn.providerId,
    };
    if (matchesMention(option, mentionQuery, normalizedQuery)) {
      matched.push(option);
    }
  }

  for (const item of CONNECTOR_MENTIONS) {
    if (hasActiveConnectors && item.toolId === "web-search") continue;
    if (matchesMention(item, mentionQuery, normalizedQuery)) matched.push(item);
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

export function didCompleteManualResearchPaperMention(
  previousValue: string,
  nextValue: string,
): boolean {
  if (nextValue.length <= previousValue.length || !nextValue.includes("@")) {
    return false;
  }
  return (
    MANUAL_RESEARCH_COMPLETION_RE.test(nextValue) &&
    !MANUAL_RESEARCH_COMPLETION_RE.test(previousValue)
  );
}
