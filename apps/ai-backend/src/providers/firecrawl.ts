import Firecrawl, { type DeveloperSearchResult, type PaperResult } from "firecrawl";
import { env, requireEnvKey } from "../config/env";

let client: Firecrawl | null = null;

const LEADING_SLASHES_RE = /^\/+/;
const PAPER_SCHEMES = ["arxiv", "doi", "pmid", "pmcid"] as const;

const PAPER_URL_BUILDERS: Readonly<Record<string, (id: string) => string>> = {
  arxiv: (id) => `https://arxiv.org/abs/${encodeURI(id)}`,
  doi: (id) => `https://doi.org/${encodeURI(id)}`,
  pmid: (id) => `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/`,
  pmcid: (id) => {
    const pmc = id.toUpperCase().startsWith("PMC") ? id.toUpperCase() : `PMC${id}`;
    return `https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(pmc)}/`;
  },
};

export function getFirecrawlClient(): Firecrawl {
  client ??= new Firecrawl({
    apiKey: requireEnvKey("FIRECRAWL_API_KEY"),
    apiUrl: env.FIRECRAWL_BASE_URL,
    timeoutMs: env.FIRECRAWL_TIMEOUT_MS,
    maxRetries: 1,
  });
  return client;
}

export function warmupFirecrawl(): void {
  if (!env.FIRECRAWL_API_KEY) return;
  getFirecrawlClient();
  void fetch(env.FIRECRAWL_BASE_URL, { method: "HEAD" }).catch(() => {});
}

export function formatFirecrawlError(
  error: unknown,
  fallback = "Firecrawl request failed",
): string {
  const err = error as { statusCode?: number; status?: number } | null;
  const status = err?.statusCode ?? err?.status;
  return typeof status === "number" ? `${fallback} (HTTP ${status})` : fallback;
}

export function extractPassageTexts(
  passages?: ReadonlyArray<{ text?: string }> | null,
): string[] {
  if (!passages?.length) return [];
  const texts: string[] = [];
  for (let i = 0; i < passages.length; i++) {
    const text = passages[i]?.text?.trim();
    if (text) texts.push(text);
  }
  return texts;
}

export function extractSpdxLicense(raw: DeveloperSearchResult["license"]): string | undefined {
  if (typeof raw === "string") return raw.trim() || undefined;
  if (raw && typeof raw === "object" && typeof raw.spdx_id === "string") {
    return raw.spdx_id.trim() || undefined;
  }
  return undefined;
}

export function resolvePaperUrl(
  paper: Pick<PaperResult, "primaryId" | "ids" | "title">,
): string {
  const primary = paper.primaryId?.trim() ?? "";
  const colonIdx = primary.indexOf(":");
  if (colonIdx > 0) {
    const builder = PAPER_URL_BUILDERS[primary.slice(0, colonIdx).toLowerCase()];
    if (builder) {
      const val = primary.slice(colonIdx + 1).trim().replace(LEADING_SLASHES_RE, "");
      if (val) return builder(val);
    }
  }

  const ids = paper.ids;
  if (ids) {
    for (let i = 0; i < PAPER_SCHEMES.length; i++) {
      const scheme = PAPER_SCHEMES[i]!;
      const raw = ids[scheme]?.[0]?.trim().replace(LEADING_SLASHES_RE, "");
      if (raw) return PAPER_URL_BUILDERS[scheme]!(raw);
    }
  }

  const q = paper.title?.trim() || primary || "research paper";
  return `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}`;
}
