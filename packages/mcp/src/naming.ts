import { createHash } from "node:crypto";

const MAX_TOOL_NAME_LENGTH = 64;
const HASH_SUFFIX_LENGTH = 8;

/**
 * Normalizes a human connector name or provider id into a compact lowercase slug.
 */
export function toConnectorSlug(input: string): string {
  const normalized = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return normalized.length > 0 ? normalized : "connector";
}

function sanitizeSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Generates a collision-safe, provider-compatible public tool name in the form
 * `mcp__<serverSlug>__<toolName>`, bounded to 64 characters.
 */
export function publicMcpToolName(
  serverSlug: string,
  rawToolName: string,
  usedNames?: Set<string>,
): string {
  const safeSlug = sanitizeSegment(toConnectorSlug(serverSlug), "mcp");
  const safeTool = sanitizeSegment(rawToolName, "tool");
  const base = `mcp__${safeSlug}__${safeTool}`;

  const needsHash =
    base.length > MAX_TOOL_NAME_LENGTH || Boolean(usedNames?.has(base));

  if (!needsHash) {
    usedNames?.add(base);
    return base;
  }

  let attempt = 0;
  while (true) {
    const hashInput =
      attempt === 0
        ? `${serverSlug}:${rawToolName}`
        : `${serverSlug}:${rawToolName}:${attempt}`;
    const digest = createHash("sha256")
      .update(hashInput)
      .digest("hex")
      .slice(0, HASH_SUFFIX_LENGTH);
    const maxPrefixLength = MAX_TOOL_NAME_LENGTH - HASH_SUFFIX_LENGTH - 1;
    const prefix = base.slice(0, Math.max(1, maxPrefixLength)).replace(/_+$/g, "");
    const candidate = `${prefix}_${digest}`;
    if (!usedNames?.has(candidate)) {
      usedNames?.add(candidate);
      return candidate;
    }
    attempt += 1;
  }
}
