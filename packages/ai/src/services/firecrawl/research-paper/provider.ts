import type { ResearchPaperIds, ResearchPaperItem } from "@satyaki/types";
import { createLinkedTimeoutSignal } from "../../../common/async/linked-timeout.js";
import { sanitizeProviderError } from "../../../common/errors/sanitize-provider-error.js";
import { WebSearchError } from "../../web-search/errors.js";
import {
  FIRECRAWL_DEFAULT_BASE_URL,
  FIRECRAWL_DEFAULT_TIMEOUT_MS,
  resolveFirecrawlConfig,
} from "../config.js";
import { resolveResearchPaperUrl } from "./query.js";
import {
  FIRECRAWL_RESEARCH_DEFAULT_K,
  FIRECRAWL_RESEARCH_MAX_AUTHORS,
  FIRECRAWL_RESEARCH_MAX_K,
  FIRECRAWL_RESEARCH_PROVIDER_ID,
  type FirecrawlResearchFetchFn,
  type FirecrawlResearchPaperProvider,
  type FirecrawlResearchPaperProviderResult,
  type FirecrawlResearchPaperRawItem,
  type FirecrawlResearchPaperSearchRequest,
  type FirecrawlResearchPapersApiResponse,
} from "./types.js";

export function createAbortedResearchError(cause?: unknown): WebSearchError {
  return new WebSearchError("Research paper search aborted", "WEB_ABORTED", {
    cause,
  });
}

function normalizeStringList(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    items.push(trimmed);
    if (items.length >= maxItems) break;
  }
  return items;
}

function normalizeAuthors(value: unknown, maxItems: number): string[] {
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return normalizeStringList(value, maxItems);
}

function normalizePaperIds(raw: unknown): ResearchPaperIds | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  const arxiv = normalizeStringList(record.arxiv, 4);
  const doi = normalizeStringList(record.doi, 4);
  const pmid = normalizeStringList(record.pmid, 4);
  const pmcid = normalizeStringList(record.pmcid, 4);

  if (
    arxiv.length === 0 &&
    doi.length === 0 &&
    pmid.length === 0 &&
    pmcid.length === 0
  ) {
    return undefined;
  }

  return {
    ...(arxiv.length > 0 ? { arxiv } : {}),
    ...(doi.length > 0 ? { doi } : {}),
    ...(pmid.length > 0 ? { pmid } : {}),
    ...(pmcid.length > 0 ? { pmcid } : {}),
  };
}

function normalizeRawPaperItem(
  raw: FirecrawlResearchPaperRawItem,
  index: number,
): ResearchPaperItem | null {
  if (typeof raw !== "object" || raw === null) return null;

  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const ids = normalizePaperIds(raw.ids);
  const primaryId =
    typeof raw.primaryId === "string" && raw.primaryId.trim()
      ? raw.primaryId.trim()
      : ids?.arxiv?.[0]
        ? `arxiv:${ids.arxiv[0]}`
        : ids?.doi?.[0]
          ? `doi:${ids.doi[0]}`
          : ids?.pmid?.[0]
            ? `pmid:${ids.pmid[0]}`
            : ids?.pmcid?.[0]
              ? `pmcid:${ids.pmcid[0]}`
              : "";
  const paperId =
    typeof raw.paperId === "string" && raw.paperId.trim()
      ? raw.paperId.trim()
      : primaryId || `paper-${index + 1}`;

  if (!title && !primaryId) {
    return null;
  }

  const effectiveTitle = title || primaryId;
  const abstract =
    typeof raw.abstract === "string" && raw.abstract.trim()
      ? raw.abstract.trim()
      : undefined;
  const authors = normalizeAuthors(
    raw.authors,
    FIRECRAWL_RESEARCH_MAX_AUTHORS,
  );
  const createdDate =
    typeof raw.createdDate === "string" && raw.createdDate.trim()
      ? raw.createdDate.trim()
      : undefined;
  const updateDate =
    typeof raw.updateDate === "string" && raw.updateDate.trim()
      ? raw.updateDate.trim()
      : undefined;
  const score =
    typeof raw.score === "number" && Number.isFinite(raw.score)
      ? raw.score
      : undefined;
  const url = resolveResearchPaperUrl({
    url: typeof raw.url === "string" ? raw.url : undefined,
    primaryId,
    ids,
    title: effectiveTitle,
    paperId,
  });

  return {
    paperId,
    primaryId: primaryId || paperId,
    ...(ids ? { ids } : {}),
    title: effectiveTitle,
    ...(abstract ? { abstract } : {}),
    ...(typeof raw.fullTextLicensed === "boolean"
      ? { fullTextLicensed: raw.fullTextLicensed }
      : {}),
    authors,
    ...(createdDate ? { createdDate } : {}),
    ...(updateDate ? { updateDate } : {}),
    ...(score !== undefined ? { score } : {}),
    url,
  };
}

function clampResultCount(k?: number): number {
  if (typeof k !== "number" || !Number.isFinite(k)) {
    return FIRECRAWL_RESEARCH_DEFAULT_K;
  }
  return Math.min(FIRECRAWL_RESEARCH_MAX_K, Math.max(1, Math.trunc(k)));
}

export function buildFirecrawlResearchPapersUrl(params: {
  baseUrl: string;
  query: string;
  k: number;
}): string {
  const normalizedBase = params.baseUrl.trim().replace(/\/+$/, "");
  const endpoint = new URL(`${normalizedBase}/v2/search/research/papers`);
  endpoint.searchParams.set("query", params.query);
  endpoint.searchParams.set("k", String(params.k));
  return endpoint.toString();
}

export class FirecrawlResearchPapersProvider
  implements FirecrawlResearchPaperProvider
{
  readonly id = FIRECRAWL_RESEARCH_PROVIDER_ID;

  constructor(
    private readonly options: {
      apiKey: string;
      baseUrl?: string;
      defaultK?: number;
      timeoutMs?: number;
      fetch?: FirecrawlResearchFetchFn;
    },
  ) {}

  available(): boolean {
    return (
      this.options.apiKey.trim().length > 0 &&
      URL.canParse(this.options.baseUrl ?? FIRECRAWL_DEFAULT_BASE_URL)
    );
  }

  async searchPapers(
    request: FirecrawlResearchPaperSearchRequest,
    parentSignal?: AbortSignal,
  ): Promise<FirecrawlResearchPaperProviderResult> {
    const apiKey = this.options.apiKey.trim();
    if (!apiKey) {
      throw new WebSearchError(
        "Missing FIRECRAWL_API_KEY environment variable.",
        "WEB_PROVIDER_CREDENTIAL_MISSING",
      );
    }

    if (parentSignal?.aborted) {
      throw createAbortedResearchError(parentSignal.reason);
    }

    const query = request.query.trim();
    if (!query) {
      throw new WebSearchError(
        "Research paper search query must not be empty.",
        "WEB_INVALID_ARGS",
      );
    }

    const baseUrl =
      this.options.baseUrl?.trim() || FIRECRAWL_DEFAULT_BASE_URL;
    const k = clampResultCount(request.k ?? this.options.defaultK);
    const timeoutMs = this.options.timeoutMs ?? FIRECRAWL_DEFAULT_TIMEOUT_MS;
    const fetchImpl = this.options.fetch ?? globalThis.fetch;
    const requestUrl = buildFirecrawlResearchPapersUrl({
      baseUrl,
      query,
      k,
    });

    const { signal, cleanup } = createLinkedTimeoutSignal(
      timeoutMs,
      parentSignal,
      "Research paper search timed out.",
    );

    try {
      const researchResponse = await fetchImpl(requestUrl, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        signal,
      });

      if (!researchResponse.ok) {
        let detail = "";
        try {
          detail = (await researchResponse.text()).slice(0, 240).trim();
        } catch {
          // Ignore body read failure on HTTP error responses
        }
        const statusSummary = `Firecrawl research search HTTP ${researchResponse.status}`;
        throw new Error(detail ? `${statusSummary}: ${detail}` : statusSummary);
      }

      const payload =
        (await researchResponse.json()) as FirecrawlResearchPapersApiResponse;

      if (payload.success === false) {
        throw new Error(
          payload.error ||
            payload.detail ||
            payload.message ||
            payload.title ||
            "Firecrawl research papers API returned success=false.",
        );
      }

      const researchBlock = payload.data?.indexes?.research;
      const rawResults = Array.isArray(payload.results)
        ? payload.results
        : Array.isArray(payload.data?.results)
          ? payload.data.results
          : Array.isArray(researchBlock?.results)
            ? researchBlock.results
            : [];

      const papers: ResearchPaperItem[] = [];
      for (let i = 0; i < rawResults.length; i += 1) {
        const normalized = normalizeRawPaperItem(rawResults[i]!, i);
        if (normalized) {
          papers.push(normalized);
        }
      }

      const requestId =
        typeof payload.requestId === "string"
          ? payload.requestId
          : typeof researchBlock?.requestId === "string"
            ? researchBlock.requestId
            : undefined;
      const latencyMs =
        typeof payload.latencyMs === "number"
          ? payload.latencyMs
          : typeof researchBlock?.latencyMs === "number"
            ? researchBlock.latencyMs
            : undefined;

      return {
        papers,
        ...(typeof payload.partial === "boolean"
          ? { partial: payload.partial }
          : {}),
        ...(requestId ? { requestId } : {}),
        ...(latencyMs !== undefined ? { latencyMs } : {}),
      };
    } catch (error) {
      if (error instanceof WebSearchError) {
        throw error;
      }
      if (parentSignal?.aborted) {
        throw createAbortedResearchError(error);
      }
      if (
        signal.aborted &&
        signal.reason instanceof DOMException &&
        signal.reason.name === "TimeoutError"
      ) {
        throw new WebSearchError(
          "Research paper search timed out.",
          "WEB_PROVIDER_ERROR",
          { cause: error },
        );
      }
      throw new WebSearchError(
        sanitizeProviderError(
          error,
          "Failed to search research papers.",
          apiKey,
        ),
        "WEB_PROVIDER_ERROR",
        { cause: error },
      );
    } finally {
      cleanup();
    }
  }
}

export function resolveConfiguredFirecrawlResearchProvider(
  env: NodeJS.ProcessEnv = process.env,
): FirecrawlResearchPaperProvider {
  const cfg = resolveFirecrawlConfig(env);
  if (!cfg.apiKey) {
    return {
      id: FIRECRAWL_RESEARCH_PROVIDER_ID,
      available: () => false,
      async searchPapers() {
        throw new WebSearchError(
          "Missing FIRECRAWL_API_KEY environment variable on the server.",
          "WEB_PROVIDER_CREDENTIAL_MISSING",
        );
      },
    };
  }

  return new FirecrawlResearchPapersProvider({
    apiKey: cfg.apiKey,
    baseUrl: cfg.baseUrl,
    timeoutMs: cfg.timeoutMs,
  });
}
