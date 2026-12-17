import type {
  McpProviderId,
  ModelUsage,
  WebSearchMode,
  WebSearchSource,
} from "@satyaki/types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseEventData(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    throw new TypeError("Chat stream event data was not valid JSON");
  }
}

export function parseUsage(value: unknown): ModelUsage {
  if (!isRecord(value)) {
    return { inputTokens: 0, outputTokens: 0 };
  }
  return {
    inputTokens: typeof value.inputTokens === "number" ? value.inputTokens : 0,
    outputTokens:
      typeof value.outputTokens === "number" ? value.outputTokens : 0,
  };
}

export function parseStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new TypeError(`${field} must be an array of strings`);
  }
  return value;
}

function normalizeOptionalText(
  value: unknown,
  field: string,
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") return value;
  throw new TypeError(`search_results source ${field} must be a string`);
}

function normalizePublishedAt(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  throw new TypeError("search_results source publishedAt must be a string");
}

export function parseWebSearchSources(value: unknown): WebSearchSource[] {
  if (!Array.isArray(value)) {
    throw new TypeError("search_results sources must be an array");
  }
  return value.map((item) => {
    if (!isRecord(item) || typeof item.url !== "string") {
      throw new TypeError("search_results source item is malformed");
    }
    const title = normalizeOptionalText(item.title, "title");
    const snippet = normalizeOptionalText(item.snippet, "snippet");
    const publishedAt = normalizePublishedAt(item.publishedAt);
    return {
      url: item.url,
      ...(title !== undefined ? { title } : {}),
      ...(snippet !== undefined ? { snippet } : {}),
      ...(publishedAt !== undefined ? { publishedAt } : {}),
    };
  });
}

export function parseWebSearchMode(value: unknown): WebSearchMode | undefined {
  return value === "turbo" ||
    value === "fast" ||
    value === "basic" ||
    value === "advanced"
    ? value
    : undefined;
}

export function parseMcpProviderId(value: unknown): McpProviderId {
  switch (value) {
    case "database":
    case "notion":
    case "linear":
    case "slack":
    case "figma":
    case "github":
    case "firecrawl":
    case "custom":
      return value;
    default:
      return "custom";
  }
}
