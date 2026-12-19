import type {
  DeveloperPassageItem,
  DeveloperResultKind,
  DeveloperSearchItem,
} from "@satyaki/types/developer-search";
import { MAX_DEVELOPER_QUERY_CHARS } from "@satyaki/types/developer-search";
import { createLinkedTimeoutSignal } from "../../../common/async/linked-timeout.js";
import { WebSearchError } from "../../web-search/errors.js";
import {
  FIRECRAWL_DEFAULT_BASE_URL,
  FIRECRAWL_DEFAULT_TIMEOUT_MS,
  resolveFirecrawlConfig,
} from "../config.js";
import {
  clampIndexResultCount,
  dedupeAndCap,
  extractIndexEnvelope,
  normalizeHttpUrl,
  readBoundedHttpError,
  readBoundedJsonResponse,
  toIndexProviderError,
  truncatePreservingMarkdown,
} from "../shared.js";
import {
  FIRECRAWL_DEVELOPER_DEFAULT_K,
  FIRECRAWL_DEVELOPER_MAX_CHARS_PER_ITEM,
  FIRECRAWL_DEVELOPER_MAX_K,
  FIRECRAWL_DEVELOPER_MAX_PASSAGES_PER_ITEM,
  FIRECRAWL_DEVELOPER_PROVIDER_ID,
  type FirecrawlDeveloperApiResponse,
  type FirecrawlDeveloperFetchFn,
  type FirecrawlDeveloperProvider,
  type FirecrawlDeveloperProviderResult,
  type FirecrawlDeveloperRawItem,
  type FirecrawlDeveloperSearchRequest,
} from "./types.js";

const KIND_BY_ID_PREFIX: Readonly<Record<string, DeveloperResultKind>> = {
  doc: "doc",
  readme: "readme",
  issue: "issue",
  pull_request: "pull_request",
  pr: "pull_request",
  web: "web",
};

const MAX_ID_CHARS = 512;
const MAX_TITLE_CHARS = 240;
const MAX_LICENSE_CHARS = 80;

export function createAbortedDeveloperSearchError(
  cause?: unknown,
): WebSearchError {
  return new WebSearchError("Developer search aborted", "WEB_ABORTED", {
    cause,
  });
}

export function resolveDeveloperResultKind(rawId: string): DeveloperResultKind {
  const colonIdx = rawId.indexOf(":");
  if (colonIdx <= 0) return "web";
  const prefix = rawId.slice(0, colonIdx).toLowerCase();
  return KIND_BY_ID_PREFIX[prefix] ?? "web";
}

export function clampDeveloperResultCount(k?: number): number {
  return clampIndexResultCount(
    k,
    FIRECRAWL_DEVELOPER_DEFAULT_K,
    FIRECRAWL_DEVELOPER_MAX_K,
  );
}

function normalizeLicense(
  raw: FirecrawlDeveloperRawItem["license"],
): string | undefined {
  if (typeof raw === "string") {
    const trimmed = raw.trim().slice(0, MAX_LICENSE_CHARS);
    return trimmed || undefined;
  }
  if (typeof raw === "object" && raw !== null) {
    const spdx =
      typeof raw.spdx_id === "string"
        ? raw.spdx_id.trim().slice(0, MAX_LICENSE_CHARS)
        : "";
    return spdx || undefined;
  }
  return undefined;
}

function normalizePassages(
  rawPassages: FirecrawlDeveloperRawItem["passages"],
): DeveloperPassageItem[] {
  if (!Array.isArray(rawPassages)) return [];
  const passages: DeveloperPassageItem[] = [];
  let remainingChars = FIRECRAWL_DEVELOPER_MAX_CHARS_PER_ITEM;
  const scanLimit = Math.min(
    rawPassages.length,
    FIRECRAWL_DEVELOPER_MAX_PASSAGES_PER_ITEM * 4,
  );

  for (let i = 0; i < scanLimit; i += 1) {
    if (remainingChars <= 0) break;
    const entry = rawPassages[i];
    if (typeof entry !== "object" || entry === null) continue;
    const rawText = typeof entry.text === "string" ? entry.text : "";
    const { text, wasTruncated } = truncatePreservingMarkdown(
      rawText,
      remainingChars,
    );
    if (!text) continue;
    remainingChars -= text.length;
    const citationUrl = normalizeHttpUrl(entry.citation_url)?.href;
    const fullTokensEst =
      typeof entry.full_tokens_est === "number" &&
      Number.isFinite(entry.full_tokens_est) &&
      entry.full_tokens_est > 0
        ? Math.trunc(entry.full_tokens_est)
        : undefined;

    passages.push({
      text,
      ...(citationUrl ? { citationUrl } : {}),
      ...(wasTruncated || entry.truncated === true ? { truncated: true } : {}),
      ...(fullTokensEst !== undefined ? { fullTokensEst } : {}),
    });
    if (passages.length >= FIRECRAWL_DEVELOPER_MAX_PASSAGES_PER_ITEM) break;
  }
  return passages;
}

function normalizeDeveloperItem(
  raw: FirecrawlDeveloperRawItem,
  index: number,
): DeveloperSearchItem | null {
  if (typeof raw !== "object" || raw === null) return null;

  const rawId =
    typeof raw.id === "string" ? raw.id.trim().slice(0, MAX_ID_CHARS) : "";
  const idColonIdx = rawId.indexOf(":");
  const urlFromId =
    idColonIdx > 0 ? normalizeHttpUrl(rawId.slice(idColonIdx + 1)) : null;
  const resolved = normalizeHttpUrl(raw.url) ?? urlFromId;
  if (!resolved) return null;

  const id = rawId || `web:${resolved.href}`;
  const kind = resolveDeveloperResultKind(id);
  const passages = normalizePassages(raw.passages);
  const rawTitle = typeof raw.title === "string" ? raw.title.trim() : "";
  const fallbackTitle =
    idColonIdx > 0 && !urlFromId
      ? rawId.slice(idColonIdx + 1).trim()
      : resolved.host;
  const title = (rawTitle || fallbackTitle || `Result ${index + 1}`).slice(
    0,
    MAX_TITLE_CHARS,
  );
  const license = normalizeLicense(raw.license);

  return {
    id,
    kind,
    url: resolved.href,
    title,
    passages,
    ...(license ? { license } : {}),
  };
}

export function buildFirecrawlDeveloperSearchUrl(baseUrl: string): string {
  const normalizedBase = baseUrl.trim().replace(/\/+$/, "");
  return new URL(`${normalizedBase}/v2/search/developer`).toString();
}

export class FirecrawlDeveloperSearchProvider
  implements FirecrawlDeveloperProvider
{
  readonly id = FIRECRAWL_DEVELOPER_PROVIDER_ID;

  constructor(
    private readonly options: {
      apiKey: string;
      baseUrl?: string;
      defaultK?: number;
      timeoutMs?: number;
      fetch?: FirecrawlDeveloperFetchFn;
    },
  ) {}

  available(): boolean {
    return (
      this.options.apiKey.trim().length > 0 &&
      URL.canParse(this.options.baseUrl ?? FIRECRAWL_DEFAULT_BASE_URL)
    );
  }

  async searchDeveloper(
    request: FirecrawlDeveloperSearchRequest,
    parentSignal?: AbortSignal,
  ): Promise<FirecrawlDeveloperProviderResult> {
    const apiKey = this.options.apiKey.trim();
    if (!apiKey) {
      throw new WebSearchError(
        "Missing FIRECRAWL_API_KEY environment variable.",
        "WEB_PROVIDER_CREDENTIAL_MISSING",
      );
    }

    if (parentSignal?.aborted) {
      throw createAbortedDeveloperSearchError(parentSignal.reason);
    }

    const query = request.query
      .trim()
      .slice(0, MAX_DEVELOPER_QUERY_CHARS)
      .trim();
    if (!query) {
      throw new WebSearchError(
        "Developer search query must not be empty.",
        "WEB_INVALID_ARGS",
      );
    }

    const baseUrl =
      this.options.baseUrl?.trim() || FIRECRAWL_DEFAULT_BASE_URL;
    const requestedK = request.k ?? this.options.defaultK;
    const k = clampDeveloperResultCount(requestedK);
    const timeoutMs = this.options.timeoutMs ?? FIRECRAWL_DEFAULT_TIMEOUT_MS;
    const fetchImpl = this.options.fetch ?? globalThis.fetch;
    const requestUrl = buildFirecrawlDeveloperSearchUrl(baseUrl);

    const { signal, cleanup } = createLinkedTimeoutSignal(
      timeoutMs,
      parentSignal,
      "Developer search timed out.",
    );

    try {
      const response = await fetchImpl(requestUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          requestedK !== undefined ? { query, k } : { query },
        ),
        signal,
      });

      if (!response.ok) {
        throw await readBoundedHttpError(
          response,
          "Firecrawl developer search",
        );
      }

      const payload = await readBoundedJsonResponse<FirecrawlDeveloperApiResponse>(
        response,
        "Firecrawl developer search",
      );
      const envelope = extractIndexEnvelope(
        payload,
        "developer",
        "Firecrawl developer search API",
      );
      const { items, truncated } = dedupeAndCap(
        envelope.rawResults,
        k,
        normalizeDeveloperItem,
        (item) => item.url.toLowerCase(),
      );

      return {
        items,
        ...(truncated ? { truncated: true } : {}),
        ...(envelope.partial !== undefined
          ? { partial: envelope.partial }
          : {}),
        ...(envelope.requestId ? { requestId: envelope.requestId } : {}),
        ...(envelope.latencyMs !== undefined
          ? { latencyMs: envelope.latencyMs }
          : {}),
      };
    } catch (error) {
      throw toIndexProviderError(error, {
        apiKey,
        signal,
        parentSignal,
        abortMessage: "Developer search aborted",
        timeoutMessage: "Developer search timed out.",
        fallbackMessage: "Failed to search developer index.",
      });
    } finally {
      cleanup();
    }
  }
}

export function resolveConfiguredFirecrawlDeveloperProvider(
  env: NodeJS.ProcessEnv = process.env,
): FirecrawlDeveloperProvider {
  const cfg = resolveFirecrawlConfig(env);
  if (!cfg.apiKey) {
    return {
      id: FIRECRAWL_DEVELOPER_PROVIDER_ID,
      available: () => false,
      async searchDeveloper() {
        throw new WebSearchError(
          "Missing FIRECRAWL_API_KEY environment variable on the server.",
          "WEB_PROVIDER_CREDENTIAL_MISSING",
        );
      },
    };
  }

  return new FirecrawlDeveloperSearchProvider({
    apiKey: cfg.apiKey,
    baseUrl: cfg.baseUrl,
    timeoutMs: cfg.timeoutMs,
  });
}
