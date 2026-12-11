import { randomUUID } from "node:crypto";
import { jsonSchema, tool, type JSONSchema7, type ToolSet } from "ai";
import type {
  McpConnectionPublic,
  McpProviderId,
  McpToolCallEvent,
} from "@satyaki/types";
import { scrubMcpSecret } from "./crypto.js";
import { publicMcpToolName } from "./naming.js";
import type { McpConnectorManager } from "./pool.js";

const MAX_TOOL_OUTPUT_CHARS = 12_000;
const MAX_PREVIEW_CHARS = 240;
const MAX_PROMPT_SELECTED_TOOLS = 16;
const VALID_TOOL_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;
const IDENTITY_TOOL_RE =
  /(?:^|__|_|-)(?:get_me|whoami|current_user|get_user|list[_-]databases|list[_-]collections|list[_-]tables|collection[_-]schema|db[_-]stats|get_workspace)(?:$|_|-)/i;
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

/**
 * Keeps tool sets compact (<= 16 tools) when a connector exposes dozens of tools
 * (e.g. GitHub's 46 tools), dramatically improving tool selection reliability and
 * preventing provider schema-complexity limits (such as Google AI Studio FSM caps).
 */
export function selectRelevantMcpTools(
  tools: ToolSet,
  prompt?: string,
  maxTools = MAX_PROMPT_SELECTED_TOOLS,
): ToolSet {
  const entries = Object.entries(tools);
  if (!prompt?.trim() || entries.length <= maxTools) {
    return tools;
  }

  const promptTokens = tokenizeForToolRanking(prompt);
  const promptWantsWrite = WRITE_PROMPT_RE.test(prompt);

  const scored = entries.map(([name, def], index) => {
    const desc =
      def && typeof def === "object" && "description" in def && typeof def.description === "string"
        ? def.description
        : "";
    const haystack = `${name} ${desc}`.toLowerCase();
    const nameLower = name.toLowerCase();

    let score = 0;
    if (IDENTITY_TOOL_RE.test(nameLower)) {
      score += 12;
    }
    if (/(?:search[_-]|list[_-]|get[_-]|find(?:[_-]|$)|query|read[_-]|fetch[_-]|aggregate|count|schema|stats)/.test(nameLower)) {
      score += 2;
    }
    if (!promptWantsWrite && WRITE_TOOL_RE.test(nameLower)) {
      score -= 6;
    }

    for (const tok of promptTokens) {
      // Prefix stem match (e.g., "repo" matches "repositories", "commit" matches "commits")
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
  const selected: ToolSet = {};
  for (const item of scored.slice(0, maxTools)) {
    selected[item.name] = item.def;
  }
  return selected;
}

/**
 * Picks clean, model-friendly tool names so lightweight models (e.g. Gemini Flash Lite)
 * invoke tools reliably instead of stripping long connector prefixes.
 * Uses the raw MCP tool name whenever valid and unique across active connectors,
 * falling back to `<providerId>__<name>` or `publicMcpToolName` on collisions.
 */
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

  const shortPrefixed = `${providerId}__${trimmed}`.replace(/[^A-Za-z0-9_-]/g, "_");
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

/**
 * Resolves a model-emitted tool name against the active ToolSet when a model
 * adds or strips a connector prefix (e.g., calling `get_me` for `github__get_me`).
 */
export function findMatchingMcpToolName(
  requestedName: string,
  availableToolNames: readonly string[],
): string | null {
  if (availableToolNames.includes(requestedName)) {
    return requestedName;
  }

  const normalized = requestedName.trim();
  const suffix = normalized.includes("__")
    ? normalized.split("__").pop() ?? normalized
    : normalized;

  const matches = availableToolNames.filter((candidate) => {
    if (candidate === suffix) return true;
    return candidate.endsWith(`__${suffix}`);
  });

  return matches.length === 1 ? matches[0]! : null;
}

export interface ResolvedMcpToolkit {
  tools: ToolSet;
  connectors: McpConnectionPublic[];
  connectionErrors: Array<{
    connectorId: string;
    connectorName: string;
    providerId: McpProviderId;
    error: string;
  }>;
}

function simplifyJsonSchemaNode(
  node: unknown,
  depth = 0,
): JSONSchema7 {
  if (!node || typeof node !== "object" || Array.isArray(node)) {
    return { type: "string" };
  }
  if (depth > 5) {
    return { type: "object" };
  }

  const raw = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  if (typeof raw.description === "string" && raw.description.trim()) {
    out.description = raw.description.trim().slice(0, 200);
  }

  if (Array.isArray(raw.enum) && raw.enum.length > 0 && raw.enum.length <= 24) {
    out.enum = raw.enum;
  }

  const rawType = Array.isArray(raw.type)
    ? raw.type.find((t) => typeof t === "string" && t !== "null")
    : raw.type;

  if (rawType === "object" || raw.properties) {
    out.type = "object";
    const props: Record<string, JSONSchema7> = {};
    if (
      raw.properties &&
      typeof raw.properties === "object" &&
      !Array.isArray(raw.properties)
    ) {
      for (const [key, val] of Object.entries(
        raw.properties as Record<string, unknown>,
      )) {
        props[key] = simplifyJsonSchemaNode(val, depth + 1);
      }
    }
    out.properties = props;
    if (Array.isArray(raw.required)) {
      const req = raw.required.filter(
        (entry): entry is string =>
          typeof entry === "string" && entry in props,
      );
      if (req.length > 0) {
        out.required = req;
      }
    }
    return out as JSONSchema7;
  }

  if (rawType === "array") {
    out.type = "array";
    out.items = raw.items
      ? simplifyJsonSchemaNode(raw.items, depth + 1)
      : { type: "string" };
    return out as JSONSchema7;
  }

  if (
    rawType === "string" ||
    rawType === "number" ||
    rawType === "integer" ||
    rawType === "boolean"
  ) {
    out.type = rawType;
    return out as JSONSchema7;
  }

  // Handle simple anyOf/oneOf unions by picking the first non-null branch
  const union = Array.isArray(raw.anyOf)
    ? raw.anyOf
    : Array.isArray(raw.oneOf)
      ? raw.oneOf
      : null;
  if (union) {
    const firstNonNull = union.find(
      (branch) =>
        branch &&
        typeof branch === "object" &&
        (branch as { type?: unknown }).type !== "null",
    );
    if (firstNonNull) {
      return simplifyJsonSchemaNode(firstNonNull, depth + 1);
    }
  }

  out.type = "string";
  return out as JSONSchema7;
}

function normalizeMcpInputSchema(
  rawSchema?: Record<string, unknown>,
): JSONSchema7 {
  const simplified = simplifyJsonSchemaNode(
    rawSchema ?? { type: "object", properties: {} },
    0,
  );
  return {
    ...simplified,
    type: "object",
    properties: simplified.properties ?? {},
  };
}

function unwrapMcpContentBlocks(content: unknown): unknown {
  // Handle pool.ts structured wrapper `{ content: [...], structuredContent }`
  if (
    content !== null &&
    typeof content === "object" &&
    !Array.isArray(content) &&
    "content" in content
  ) {
    const wrapped = content as {
      content?: unknown;
      structuredContent?: unknown;
    };
    const unwrappedInner = unwrapMcpContentBlocks(wrapped.content);
    if (wrapped.structuredContent !== undefined) {
      return typeof unwrappedInner === "string" && unwrappedInner.trim()
        ? { summary: unwrappedInner, data: wrapped.structuredContent }
        : wrapped.structuredContent;
    }
    return unwrappedInner;
  }

  if (
    Array.isArray(content) &&
    content.length > 0 &&
    content.every(
      (block) =>
        block !== null &&
        typeof block === "object" &&
        (block as { type?: unknown }).type === "text" &&
        typeof (block as { text?: unknown }).text === "string",
    )
  ) {
    const joined = (content as Array<{ text: string }>)
      .map((block) => block.text)
      .join("\n")
      .trim();
    if (joined.startsWith("{") || joined.startsWith("[")) {
      try {
        return JSON.parse(joined) as unknown;
      } catch {
        return joined;
      }
    }
    return joined;
  }
  return content;
}

function compactToolJson(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => compactToolJson(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    // Strip noisy URI-template metadata fields (e.g. GitHub's 30+ `*_url: "...{/sha}"` fields per repo)
    if (
      key.endsWith("_url") &&
      key !== "html_url" &&
      key !== "profile_url" &&
      typeof val === "string" &&
      (val.includes("{") || val.startsWith("https://api.github.com/"))
    ) {
      continue;
    }
    out[key] = compactToolJson(val, depth + 1);
  }
  return out;
}

function formatMcpToolOutput(content: unknown): {
  modelOutput: unknown;
  preview: string;
} {
  const unwrapped = compactToolJson(unwrapMcpContentBlocks(content));
  let serialized: string;
  if (typeof unwrapped === "string") {
    serialized = unwrapped;
  } else {
    try {
      serialized = JSON.stringify(unwrapped);
    } catch {
      serialized = String(unwrapped);
    }
  }

  const scrubbed = scrubMcpSecret(serialized);
  const clipped =
    scrubbed.length > MAX_TOOL_OUTPUT_CHARS
      ? `${scrubbed.slice(0, MAX_TOOL_OUTPUT_CHARS)}\n...[truncated ${scrubbed.length - MAX_TOOL_OUTPUT_CHARS} chars]`
      : scrubbed;

  const preview =
    scrubbed.length > MAX_PREVIEW_CHARS
      ? `${scrubbed.slice(0, MAX_PREVIEW_CHARS)}...`
      : scrubbed;

  if (
    clipped === scrubbed &&
    typeof unwrapped === "object" &&
    unwrapped !== null
  ) {
    return {
      modelOutput: JSON.parse(scrubbed) as unknown,
      preview,
    };
  }

  return {
    modelOutput: clipped,
    preview,
  };
}

/**
 * Resolves active enabled MCP connectors in parallel (non-blocking across servers)
 * and builds an AI SDK v7 ToolSet for multi-step `streamText` execution.
 */
export async function buildAiSdkMcpTools(params: {
  manager: McpConnectorManager;
  connectorIds: readonly string[];
  prompt?: string;
  maxTools?: number;
  signal?: AbortSignal;
  onToolEvent?: (event: McpToolCallEvent) => void;
}): Promise<ResolvedMcpToolkit> {
  const { manager, connectorIds, prompt, maxTools, signal, onToolEvent } = params;
  const uniqueIds = Array.from(
    new Set(connectorIds.map((id) => id.trim()).filter(Boolean)),
  );

  if (uniqueIds.length === 0) {
    return { tools: {}, connectors: [], connectionErrors: [] };
  }

  const allRecords = await manager.listConnectors();
  const byId = new Map(allRecords.map((item) => [item.id, item]));
  const targets = uniqueIds
    .map((id) => byId.get(id))
    .filter((item): item is McpConnectionPublic => Boolean(item && item.enabled));

  if (targets.length === 0) {
    return { tools: {}, connectors: [], connectionErrors: [] };
  }

  // Sync/connect requested connectors concurrently so one slow server never blocks others.
  const settled = await Promise.allSettled(
    targets.map(async (connector) => {
      if (connector.status === "connected" && connector.tools.length > 0) {
        await manager.ensureConnected(connector.id, signal);
        return (await manager.getConnector(connector.id)) ?? connector;
      }
      return manager.refreshConnector(connector.id, signal);
    }),
  );

  const tools: ToolSet = {};
  const usedNames = new Set<string>();
  const connectors: McpConnectionPublic[] = [];
  const connectionErrors: ResolvedMcpToolkit["connectionErrors"] = [];

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i]!;
    const outcome = settled[i]!;
    if (outcome.status === "rejected") {
      const errorMessage = scrubMcpSecret(
        outcome.reason instanceof Error
          ? outcome.reason.message
          : "Failed to connect MCP server.",
      );
      connectionErrors.push({
        connectorId: target.id,
        connectorName: target.name,
        providerId: target.providerId,
        error: errorMessage,
      });
      continue;
    }

    connectors.push(outcome.value);
  }

  // Count raw tool names across connected servers so unique names stay clean and unprefixed.
  const rawNameCounts = new Map<string, number>();
  for (const synced of connectors) {
    for (const mcpTool of synced.tools) {
      const key = mcpTool.name.trim();
      rawNameCounts.set(key, (rawNameCounts.get(key) ?? 0) + 1);
    }
  }

  for (const synced of connectors) {
    for (const mcpTool of synced.tools) {
      const safeName = resolveAiSdkToolName({
        rawToolName: mcpTool.name,
        providerId: synced.providerId,
        connectorSlug: synced.slug,
        isRawNameColliding: (rawNameCounts.get(mcpTool.name.trim()) ?? 0) > 1,
        usedNames,
      });
      const description = mcpTool.description
        ? `[${synced.name}] ${mcpTool.description}`
        : `Call MCP tool '${mcpTool.name}' on ${synced.name}.`;

      tools[safeName] = tool({
        description,
        inputSchema: jsonSchema<Record<string, unknown>>(
          normalizeMcpInputSchema(mcpTool.inputSchema),
        ),
        execute: async (input: Record<string, unknown>, execOptions) => {
          const callId = execOptions.toolCallId || `call_${randomUUID().slice(0, 12)}`;
          const startedAt = Date.now();
          onToolEvent?.({
            callId,
            connectorId: synced.id,
            connectorName: synced.name,
            providerId: synced.providerId,
            toolName: mcpTool.name,
            publicToolName: safeName,
            status: "calling",
            args: input,
          });

          try {
            const callSignal = execOptions.abortSignal ?? signal;
            const raw = await manager.callTool(
              synced.id,
              mcpTool.name,
              input,
              callSignal,
            );
            const durationMs = Date.now() - startedAt;
            const formatted = formatMcpToolOutput(raw.content);

            if (raw.isError) {
              const errMsg =
                formatted.preview || `MCP tool '${mcpTool.name}' returned an error.`;
              throw new Error(errMsg);
            }

            onToolEvent?.({
              callId,
              connectorId: synced.id,
              connectorName: synced.name,
              providerId: synced.providerId,
              toolName: mcpTool.name,
              publicToolName: safeName,
              status: "done",
              args: input,
              resultPreview: formatted.preview,
              durationMs,
            });
            return formatted.modelOutput;
          } catch (error) {
            const durationMs = Date.now() - startedAt;
            const errMsg = scrubMcpSecret(
              error instanceof Error ? error.message : "MCP tool execution failed.",
            );
            onToolEvent?.({
              callId,
              connectorId: synced.id,
              connectorName: synced.name,
              providerId: synced.providerId,
              toolName: mcpTool.name,
              publicToolName: safeName,
              status: "error",
              args: input,
              error: errMsg,
              durationMs,
            });
            throw new Error(errMsg, { cause: error });
          }
        },
      });
    }
  }

  return {
    tools: selectRelevantMcpTools(tools, prompt, maxTools),
    connectors,
    connectionErrors,
  };
}
