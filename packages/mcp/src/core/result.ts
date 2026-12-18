import { scrubMcpSecret } from "./redact.js";
import type { OutputCompactorHook } from "./types.js";

export const MAX_TOOL_OUTPUT_CHARS = 12_000;
export const MAX_PREVIEW_CHARS = 240;

export function unwrapMcpContentBlocks(content: unknown, depth = 0): unknown {
  if (depth > 8) {
    return content;
  }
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
    const unwrappedInner = unwrapMcpContentBlocks(wrapped.content, depth + 1);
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

export function formatMcpToolOutput(
  content: unknown,
  compactOutput?: OutputCompactorHook,
): {
  modelOutput: unknown;
  preview: string;
} {
  const raw = unwrapMcpContentBlocks(content);
  const unwrapped = compactOutput ? compactOutput(raw) : raw;

  let serialized: string;
  if (typeof unwrapped === "string") {
    serialized = unwrapped;
  } else {
    try {
      serialized = JSON.stringify(unwrapped) ?? String(unwrapped);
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
    if (scrubbed === serialized) {
      return { modelOutput: unwrapped, preview };
    }
    try {
      return {
        modelOutput: JSON.parse(scrubbed) as unknown,
        preview,
      };
    } catch {
      return {
        modelOutput: clipped,
        preview,
      };
    }
  }

  return {
    modelOutput: clipped,
    preview,
  };
}
