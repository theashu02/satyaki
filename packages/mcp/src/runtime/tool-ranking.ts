import type { McpProviderId } from "@satyaki/types";
import { publicMcpToolName } from "./naming.js";

const MAX_PROMPT_SELECTED_TOOLS = 16;
const VALID_TOOL_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;
const NON_ALNUM_RE = /[^a-z0-9]+/g;
const WHITESPACE_SPLIT_RE = /\s+/;
const READ_TOOL_RE =
  /(?:search[_-]|list[_-]|get[_-]|find(?:[_-]|$)|query|read[_-]|fetch[_-]|aggregate|count|schema|stats)/;
const IDENTITY_TOOL_RE =
  /(?:^|__|_|-)(?:get_me|whoami|current_user|get_user|list[_-]databases|list[_-]collections|list[_-]tables|collection[_-]schema|db[_-]stats|get_workspace|list[_-]teams|list[_-]projects|list[_-]workspaces|list[_-]organizations|list[_-]orgs)(?:$|_|-)/i;
const WRITE_TOOL_RE =
  /(?:^|__|_|-)(?:create|delete|update|add|push|merge|fork|assign|request|remove|drop|insert|star|unstar|dismiss|close|submit|edit|write|post|rename|switch|connect)(?:$|_|-)/i;
const WRITE_PROMPT_RE =
  /\b(?:create|delete|remove|update|edit|add|push|merge|fork|open|close|comment|reply|review|assign|write|post|insert|drop|star|unstar|submit|modify|change)\b/i;

function tokenizeStemsForToolRanking(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(NON_ALNUM_RE, " ")
    .split(WHITESPACE_SPLIT_RE);
  const stems = new Set<string>();
  for (const tok of tokens) {
    if (tok.length >= 3) {
      stems.add(tok.length > 4 ? tok.slice(0, -1) : tok);
    }
  }
  return Array.from(stems);
}

export function selectRelevantMcpTools<T extends { description?: string }>(
  tools: Record<string, T>,
  prompt?: string,
  maxTools = MAX_PROMPT_SELECTED_TOOLS,
): Record<string, T> {
  const entries = Object.entries(tools);
  if (!prompt?.trim() || entries.length <= maxTools) {
    return tools;
  }

  const promptStems = tokenizeStemsForToolRanking(prompt);
  const promptWantsWrite = WRITE_PROMPT_RE.test(prompt);

  const scored = entries.map(([name, def], index) => {
    const nameLower = name.toLowerCase();
    const descLower =
      typeof def?.description === "string" ? def.description.toLowerCase() : "";

    let score = 0;
    if (IDENTITY_TOOL_RE.test(nameLower)) score += 24;
    if (READ_TOOL_RE.test(nameLower)) score += 2;
    if (!promptWantsWrite && WRITE_TOOL_RE.test(nameLower)) score -= 6;

    for (const stem of promptStems) {
      if (nameLower.includes(stem)) {
        score += 8;
      } else if (descLower.includes(stem)) {
        score += 3;
      }
    }

    return { name, def, score, index };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const selected: Record<string, T> = Object.create(null);
  for (const item of scored.slice(0, maxTools)) {
    selected[item.name] = item.def;
  }
  return selected;
}

export function resolveAiSdkToolName(params: {
  rawToolName: string;
  providerId: McpProviderId;
  connectorSlug: string;
  isRawNameColliding: boolean;
  usedNames: Set<string>;
}): string {
  const {
    rawToolName,
    providerId,
    connectorSlug,
    isRawNameColliding,
    usedNames,
  } = params;

  const trimmed = rawToolName.trim();
  if (
    !isRawNameColliding &&
    VALID_TOOL_NAME_RE.test(trimmed) &&
    !usedNames.has(trimmed)
  ) {
    usedNames.add(trimmed);
    return trimmed;
  }

  const shortPrefixed = `${providerId}__${trimmed}`.replace(
    /[^A-Za-z0-9_-]/g,
    "_",
  );
  if (
    shortPrefixed.length <= 64 &&
    VALID_TOOL_NAME_RE.test(shortPrefixed) &&
    !usedNames.has(shortPrefixed)
  ) {
    usedNames.add(shortPrefixed);
    return shortPrefixed;
  }

  return publicMcpToolName(connectorSlug, trimmed, usedNames);
}

export function findMatchingMcpToolName(
  requestedName: string,
  availableToolNames: readonly string[],
): string | null {
  if (availableToolNames.includes(requestedName)) {
    return requestedName;
  }

  const normalized = requestedName.trim();
  const sepIndex = normalized.lastIndexOf("__");
  const suffix = sepIndex >= 0 ? normalized.slice(sepIndex + 2) : normalized;
  const suffixWithSep = `__${suffix}`;

  let matched: string | null = null;
  for (const candidate of availableToolNames) {
    if (candidate === suffix || candidate.endsWith(suffixWithSep)) {
      if (matched !== null) return null;
      matched = candidate;
    }
  }

  return matched;
}
