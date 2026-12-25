import { createLinkedTimeoutSignal } from "../../common/async/linked-timeout.js";
import { sanitizeProviderError } from "../../common/errors/sanitize-provider-error.js";
import { WebSearchError } from "../web-search/errors.js";
import {
  FIRECRAWL_DEFAULT_BASE_URL,
  FIRECRAWL_DEFAULT_TIMEOUT_MS,
} from "./config.js";

export const FIRECRAWL_INDEX_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
export const FIRECRAWL_INDEX_MAX_URL_CHARS = 2_048;

const WHITESPACE_RE = /\s+/g;
const WWW_PREFIX_RE = /^www\./;
const TRAILING_SLASHES_RE = /\/+$/;
const UTF8_DECODER = new TextDecoder();

export type FirecrawlFetchFn = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface FirecrawlIndexEnvelope<TRaw> {
  readonly rawResults: readonly TRaw[];
  readonly partial?: boolean;
  readonly requestId?: string;
  readonly latencyMs?: number;
}

export function normalizeFirecrawlBaseUrl(baseUrl?: string): string {
  return (baseUrl?.trim() || FIRECRAWL_DEFAULT_BASE_URL).replace(
    TRAILING_SLASHES_RE,
    "",
  );
}

export function isFirecrawlProviderAvailable(
  apiKey: string,
  baseUrl?: string,
): boolean {
  return (
    apiKey.trim().length > 0 &&
    URL.canParse(baseUrl?.trim() || FIRECRAWL_DEFAULT_BASE_URL)
  );
}

export function normalizeBudget(
  value: number | undefined,
  fallback: number,
): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.trunc(value))
    : fallback;
}

export function truncateCleanText(text: string, maxChars: number): string {
  if (maxChars <= 0 || !text) return "";
  const preSliceLimit = maxChars * 4;
  const candidate =
    text.length > preSliceLimit ? text.slice(0, preSliceLimit) : text;
  const compact = candidate.replace(WHITESPACE_RE, " ").trim();
  if (compact.length <= maxChars) return compact;
  if (maxChars <= 3) return compact.slice(0, maxChars);
  return `${compact.slice(0, maxChars - 3).trimEnd()}...`;
}

export function truncatePreservingMarkdown(
  text: string,
  maxChars: number,
  marker = "\n...",
): { text: string; wasTruncated: boolean } {
  if (maxChars <= 0 || !text) {
    return { text: "", wasTruncated: Boolean(text) };
  }
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) {
    return { text: trimmed, wasTruncated: false };
  }
  if (maxChars <= marker.length) {
    return { text: trimmed.slice(0, maxChars), wasTruncated: true };
  }
  return {
    text: `${trimmed.slice(0, maxChars - marker.length).trimEnd()}${marker}`,
    wasTruncated: true,
  };
}

export function clampIndexResultCount(
  k: number | undefined,
  defaultK: number,
  maxK: number,
): number {
  if (typeof k !== "number" || !Number.isFinite(k)) {
    return defaultK;
  }
  return Math.min(maxK, Math.max(1, Math.trunc(k)));
}

export function normalizeHttpUrl(
  rawUrl: string | undefined,
  maxChars = FIRECRAWL_INDEX_MAX_URL_CHARS,
): { href: string; host: string } | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed.length > maxChars) {
    return null;
  }
  const parsed = URL.parse(trimmed);
  if (
    !parsed ||
    (parsed.protocol !== "https:" && parsed.protocol !== "http:")
  ) {
    return null;
  }
  return {
    href: parsed.href,
    host: parsed.hostname.replace(WWW_PREFIX_RE, ""),
  };
}

/* O(n) single-pass dedupe with O(1) Set lookup; stops once `limit` unique items are collected. */
export function dedupeAndCap<TRaw, TItem>(
  rawItems: readonly TRaw[],
  limit: number,
  mapItem: (raw: TRaw, index: number) => TItem | null,
  getKey: (item: TItem) => string,
): { items: TItem[]; truncated: boolean } {
  const items: TItem[] = [];
  const seen = new Set<string>();
  let truncated = false;

  for (let i = 0; i < rawItems.length; i += 1) {
    const mapped = mapItem(rawItems[i]!, i);
    if (mapped === null) continue;
    const key = getKey(mapped);
    if (seen.has(key)) continue;
    if (items.length >= limit) {
      truncated = true;
      break;
    }
    seen.add(key);
    items.push(mapped);
  }

  return { items, truncated };
}

export async function readBoundedHttpError(
  response: Response,
  statusPrefix: string,
  maxDetailChars = 240,
): Promise<Error> {
  let detail = "";
  const reader = response.body?.getReader();
  if (reader) {
    const decoder = new TextDecoder();
    try {
      while (detail.length < maxDetailChars) {
        const { done, value } = await reader.read();
        if (done) break;
        detail += decoder
          .decode(value, { stream: true })
          .slice(0, maxDetailChars - detail.length);
      }
      detail = `${detail}${decoder.decode()}`.slice(0, maxDetailChars).trim();
    } catch {
      // Ignore body read failure on HTTP error responses
    } finally {
      try {
        await reader.cancel();
      } catch {
        // Stream may already be closed or aborted
      }
      reader.releaseLock();
    }
  }
  const summary = `${statusPrefix} HTTP ${response.status}`;
  return new Error(detail ? `${summary}: ${detail}` : summary);
}

export async function readBoundedJsonResponse<T>(
  response: Response,
  label: string,
  maxBytes = FIRECRAWL_INDEX_MAX_RESPONSE_BYTES,
): Promise<T> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`${label} response exceeded the size limit.`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error(`${label} returned an empty body.`);
  }

  const chunks: Uint8Array[] = [];
  let received = 0;
  let streamDone = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        streamDone = true;
        break;
      }
      if (received + value.byteLength > maxBytes) {
        throw new Error(`${label} response exceeded the size limit.`);
      }
      chunks.push(value);
      received += value.byteLength;
    }
  } finally {
    if (!streamDone) {
      try {
        await reader.cancel();
      } catch {
        // Stream may already be closed or aborted
      }
    }
    reader.releaseLock();
  }

  const bytes =
    chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks, received);
  return JSON.parse(UTF8_DECODER.decode(bytes)) as T;
}

export function extractIndexEnvelope<TRaw>(
  payload: {
    readonly success?: boolean;
    readonly partial?: boolean;
    readonly results?: readonly TRaw[];
    readonly requestId?: string;
    readonly latencyMs?: number;
    readonly error?: string;
    readonly detail?: string;
    readonly message?: string;
    readonly title?: string;
    readonly data?: {
      readonly results?: readonly TRaw[];
      readonly indexes?: Record<
        string,
        | {
            readonly results?: readonly TRaw[];
            readonly requestId?: string;
            readonly latencyMs?: number;
          }
        | undefined
      >;
    };
  },
  indexKey: string,
  apiLabel: string,
): FirecrawlIndexEnvelope<TRaw> {
  if (payload.success === false) {
    throw new Error(
      payload.error ||
        payload.detail ||
        payload.message ||
        payload.title ||
        `${apiLabel} returned success=false.`,
    );
  }

  const indexBlock = payload.data?.indexes?.[indexKey];
  const rawResults = Array.isArray(payload.results)
    ? payload.results
    : Array.isArray(payload.data?.results)
      ? payload.data.results
      : Array.isArray(indexBlock?.results)
        ? indexBlock.results
        : [];
  const requestId =
    typeof payload.requestId === "string"
      ? payload.requestId
      : typeof indexBlock?.requestId === "string"
        ? indexBlock.requestId
        : undefined;
  const latencyMs =
    typeof payload.latencyMs === "number"
      ? payload.latencyMs
      : typeof indexBlock?.latencyMs === "number"
        ? indexBlock.latencyMs
        : undefined;

  return {
    rawResults,
    ...(typeof payload.partial === "boolean"
      ? { partial: payload.partial }
      : {}),
    ...(requestId ? { requestId } : {}),
    ...(latencyMs !== undefined ? { latencyMs } : {}),
  };
}

export async function fetchFirecrawlIndexEnvelope<TRaw>(options: {
  requestUrl: string;
  method?: "GET" | "POST";
  body?: string;
  apiKey: string;
  explicitTimeoutMs?: number;
  parentSignal?: AbortSignal;
  fetchImpl?: FirecrawlFetchFn;
  indexKey: string;
  label: string;
  apiLabel: string;
  abortMessage: string;
  timeoutMessage: string;
  fallbackMessage: string;
}): Promise<FirecrawlIndexEnvelope<TRaw>> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  // Avoid stacking a redundant timeout timer when caller already supplies an abort signal
  // and no provider-specific timeout override was configured.
  const linked =
    options.explicitTimeoutMs !== undefined || !options.parentSignal
      ? createLinkedTimeoutSignal(
          options.explicitTimeoutMs ?? FIRECRAWL_DEFAULT_TIMEOUT_MS,
          options.parentSignal,
          options.timeoutMessage,
        )
      : { signal: options.parentSignal, cleanup: () => {} };

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${options.apiKey}`,
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    };
    const response = await fetchImpl(options.requestUrl, {
      ...(options.method ? { method: options.method } : {}),
      headers,
      ...(options.body !== undefined ? { body: options.body } : {}),
      signal: linked.signal,
    });

    if (!response.ok) {
      throw await readBoundedHttpError(response, options.label);
    }

    const payload = await readBoundedJsonResponse<
      Parameters<typeof extractIndexEnvelope<TRaw>>[0]
    >(response, options.label);
    return extractIndexEnvelope<TRaw>(payload, options.indexKey, options.apiLabel);
  } catch (error) {
    throw toIndexProviderError(error, {
      apiKey: options.apiKey,
      signal: linked.signal,
      parentSignal: options.parentSignal,
      abortMessage: options.abortMessage,
      timeoutMessage: options.timeoutMessage,
      fallbackMessage: options.fallbackMessage,
    });
  } finally {
    linked.cleanup();
  }
}

export function toIndexProviderError(
  error: unknown,
  options: {
    apiKey: string;
    signal: AbortSignal;
    parentSignal?: AbortSignal;
    abortMessage: string;
    timeoutMessage: string;
    fallbackMessage: string;
  },
): WebSearchError {
  if (error instanceof WebSearchError) {
    return error;
  }
  if (options.parentSignal?.aborted) {
    return new WebSearchError(options.abortMessage, "WEB_ABORTED", {
      cause: error,
    });
  }
  if (
    options.signal.aborted &&
    options.signal.reason instanceof DOMException &&
    options.signal.reason.name === "TimeoutError"
  ) {
    return new WebSearchError(options.timeoutMessage, "WEB_PROVIDER_ERROR", {
      cause: error,
    });
  }
  return new WebSearchError(
    sanitizeProviderError(error, options.fallbackMessage, options.apiKey),
    "WEB_PROVIDER_ERROR",
    { cause: error },
  );
}
