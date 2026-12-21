import type {
  McpProviderId,
  DeveloperPassageItem,
  DeveloperResultKind,
  DeveloperSearchItem,
  ModelUsage,
  ResearchPaperIds,
  ResearchPaperItem,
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

function parseOptionalStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const cleaned = value.filter(
    (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
  );
  return cleaned.length > 0 ? cleaned : undefined;
}

function parseResearchPaperIds(value: unknown): ResearchPaperIds | undefined {
  if (!isRecord(value)) return undefined;
  const arxiv = parseOptionalStringList(value.arxiv);
  const doi = parseOptionalStringList(value.doi);
  const pmid = parseOptionalStringList(value.pmid);
  const pmcid = parseOptionalStringList(value.pmcid);
  if (!arxiv && !doi && !pmid && !pmcid) return undefined;
  return {
    ...(arxiv ? { arxiv } : {}),
    ...(doi ? { doi } : {}),
    ...(pmid ? { pmid } : {}),
    ...(pmcid ? { pmcid } : {}),
  };
}

export function parseResearchPapers(
  value: unknown,
): ResearchPaperItem[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    throw new TypeError("search_results papers must be an array");
  }

  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.paperId !== "string" ||
      typeof item.primaryId !== "string" ||
      typeof item.title !== "string" ||
      typeof item.url !== "string"
    ) {
      throw new TypeError("search_results paper item is malformed");
    }

    const ids = parseResearchPaperIds(item.ids);
    const abstract = normalizeOptionalText(item.abstract, "abstract");
    const createdDate = normalizePublishedAt(item.createdDate);
    const updateDate = normalizePublishedAt(item.updateDate);
    const authors = Array.isArray(item.authors)
      ? item.authors.filter(
          (author): author is string => typeof author === "string",
        )
      : [];

    return {
      paperId: item.paperId,
      primaryId: item.primaryId,
      ...(ids ? { ids } : {}),
      title: item.title,
      ...(abstract !== undefined ? { abstract } : {}),
      ...(typeof item.fullTextLicensed === "boolean"
        ? { fullTextLicensed: item.fullTextLicensed }
        : {}),
      authors,
      ...(createdDate !== undefined ? { createdDate } : {}),
      ...(updateDate !== undefined ? { updateDate } : {}),
      ...(typeof item.score === "number" && Number.isFinite(item.score)
        ? { score: item.score }
        : {}),
      url: item.url,
    };
  });
}

const DEVELOPER_RESULT_KINDS = new Set<DeveloperResultKind>([
  "doc",
  "readme",
  "issue",
  "pull_request",
  "web",
]);

export function parseDeveloperResults(
  value: unknown,
): DeveloperSearchItem[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    throw new TypeError("search_results developerResults must be an array");
  }

  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.url !== "string" ||
      typeof item.title !== "string" ||
      typeof item.kind !== "string" ||
      !DEVELOPER_RESULT_KINDS.has(item.kind as DeveloperResultKind) ||
      !Array.isArray(item.passages)
    ) {
      throw new TypeError("search_results developer result is malformed");
    }

    const passages: DeveloperPassageItem[] = item.passages.map(
      (passage: unknown) => {
        if (!isRecord(passage) || typeof passage.text !== "string") {
          throw new TypeError("search_results developer passage is malformed");
        }
        return {
          text: passage.text,
          ...(typeof passage.citationUrl === "string"
            ? { citationUrl: passage.citationUrl }
            : {}),
          ...(typeof passage.truncated === "boolean"
            ? { truncated: passage.truncated }
            : {}),
          ...(typeof passage.fullTokensEst === "number" &&
          Number.isFinite(passage.fullTokensEst)
            ? { fullTokensEst: passage.fullTokensEst }
            : {}),
        };
      },
    );

    return {
      id: item.id,
      kind: item.kind as DeveloperResultKind,
      url: item.url,
      title: item.title,
      passages,
      ...(typeof item.license === "string" ? { license: item.license } : {}),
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
    case "himalayas":
    case "ashby":
    case "vercel":
    case "custom":
      return value;
    default:
      return "custom";
  }
}
