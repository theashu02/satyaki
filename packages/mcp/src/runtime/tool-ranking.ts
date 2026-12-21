import type { McpProviderId } from "@satyaki/types";
import { publicMcpToolName } from "./naming.js";

const MAX_PROMPT_SELECTED_TOOLS = 16;
const VALID_TOOL_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;
const IDENTITY_TOOL_RE =
  /(?:^|__|_|-)(?:get_me|whoami|current_user|get_user|list[_-]databases|list[_-]collections|list[_-]tables|collection[_-]schema|db[_-]stats|get_workspace|list[_-]teams|list[_-]projects|list[_-]workspaces|list[_-]organizations|list[_-]orgs)(?:$|_|-)/i;
const WRITE_TOOL_RE =
  /(?:^|__|_|-)(?:create|delete|update|add|push|merge|fork|assign|request|remove|drop|insert|star|unstar|dismiss|close|submit|edit|write|post|rename|switch|connect)(?:$|_|-)/i;
const WRITE_PROMPT_RE =
  /\b(?:create|delete|remove|update|edit|add|push|merge|fork|open|close|comment|reply|review|assign|write|post|insert|drop|star|unstar|submit|modify|change)\b/i;

function tokenizeForToolRanking(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 3);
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

  const promptTokens = tokenizeForToolRanking(prompt);
  const promptWantsWrite = WRITE_PROMPT_RE.test(prompt);

  const scored = entries.map(([name, def], index) => {
    const desc = typeof def?.description === "string" ? def.description : "";
    const haystack = `${name} ${desc}`.toLowerCase();
    const nameLower = name.toLowerCase();

    let score = 0;
    if (IDENTITY_TOOL_RE.test(nameLower)) score += 24;
    if (
      /(?:search[_-]|list[_-]|get[_-]|find(?:[_-]|$)|query|read[_-]|fetch[_-]|aggregate|count|schema|stats)/.test(
        nameLower,
      )
    ) {
      score += 2;
    }
    if (!promptWantsWrite && WRITE_TOOL_RE.test(nameLower)) score -= 6;

    for (const tok of promptTokens) {
      const stem = tok.length > 4 ? tok.slice(0, -1) : tok;
      if (nameLower.includes(tok) || nameLower.includes(stem)) {
        score += 8;
      } else if (haystack.includes(tok) || haystack.includes(stem)) {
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
  const suffix = normalized.includes("__")
    ? (normalized.split("__").pop() ?? normalized)
    : normalized;

  const matches = availableToolNames.filter((candidate) => {
    if (candidate === suffix) return true;
    return candidate.endsWith(`__${suffix}`);
  });

  return matches.length === 1 ? matches[0]! : null;
}
