import {
  extractResearchPaperQuery,
  hasResearchPaperMention,
  MAX_RESEARCH_QUERY_CHARS,
  stripResearchPaperMentions,
} from "@satyaki/types";
import type { ResearchPaperIds } from "@satyaki/types";

export {
  extractResearchPaperQuery,
  hasResearchPaperMention,
  MAX_RESEARCH_QUERY_CHARS,
  stripResearchPaperMentions,
};

function cleanIdentifierValue(raw: string, prefix: string): string {
  const withoutPrefix = raw.toLowerCase().startsWith(prefix)
    ? raw.slice(prefix.length)
    : raw;
  return withoutPrefix.trim().replace(/^\/+/, "");
}

function buildArxivUrl(rawId: string): string | undefined {
  const id = cleanIdentifierValue(rawId, "arxiv:");
  if (!id) return undefined;
  const candidate = `https://arxiv.org/abs/${encodeURI(id)}`;
  return URL.canParse(candidate) ? candidate : undefined;
}

function buildDoiUrl(rawId: string): string | undefined {
  const id = cleanIdentifierValue(rawId, "doi:");
  if (!id) return undefined;
  const candidate = `https://doi.org/${encodeURI(id)}`;
  return URL.canParse(candidate) ? candidate : undefined;
}

function buildPubmedUrl(rawId: string): string | undefined {
  const id = cleanIdentifierValue(rawId, "pmid:");
  if (!id) return undefined;
  const candidate = `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/`;
  return URL.canParse(candidate) ? candidate : undefined;
}

function buildPmcUrl(rawId: string): string | undefined {
  const rawClean = cleanIdentifierValue(rawId, "pmcid:");
  if (!rawClean) return undefined;
  const id = rawClean.toUpperCase().startsWith("PMC")
    ? rawClean.toUpperCase()
    : `PMC${rawClean}`;
  const candidate = `https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(id)}/`;
  return URL.canParse(candidate) ? candidate : undefined;
}

export function resolveResearchPaperUrl(input: {
  readonly url?: string;
  readonly primaryId?: string;
  readonly ids?: ResearchPaperIds;
  readonly title?: string;
  readonly paperId?: string;
}): string {
  const explicitUrl = input.url?.trim();
  if (explicitUrl && URL.canParse(explicitUrl)) {
    const parsed = new URL(explicitUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  }

  const primary = input.primaryId?.trim() ?? "";
  const primaryLower = primary.toLowerCase();

  if (primaryLower.startsWith("arxiv:")) {
    const arxivUrl = buildArxivUrl(primary);
    if (arxivUrl) return arxivUrl;
  }
  if (primaryLower.startsWith("doi:")) {
    const doiUrl = buildDoiUrl(primary);
    if (doiUrl) return doiUrl;
  }
  if (primaryLower.startsWith("pmid:")) {
    const pubmedUrl = buildPubmedUrl(primary);
    if (pubmedUrl) return pubmedUrl;
  }
  if (primaryLower.startsWith("pmcid:")) {
    const pmcUrl = buildPmcUrl(primary);
    if (pmcUrl) return pmcUrl;
  }

  const arxivFallback = input.ids?.arxiv?.[0];
  if (arxivFallback) {
    const arxivUrl = buildArxivUrl(arxivFallback);
    if (arxivUrl) return arxivUrl;
  }

  const doiFallback = input.ids?.doi?.[0];
  if (doiFallback) {
    const doiUrl = buildDoiUrl(doiFallback);
    if (doiUrl) return doiUrl;
  }

  const pmidFallback = input.ids?.pmid?.[0];
  if (pmidFallback) {
    const pubmedUrl = buildPubmedUrl(pmidFallback);
    if (pubmedUrl) return pubmedUrl;
  }

  const pmcidFallback = input.ids?.pmcid?.[0];
  if (pmcidFallback) {
    const pmcUrl = buildPmcUrl(pmcidFallback);
    if (pmcUrl) return pmcUrl;
  }

  const fallbackQuery =
    input.title?.trim() || primary || input.paperId?.trim() || "research paper";
  return `https://scholar.google.com/scholar?q=${encodeURIComponent(fallbackQuery)}`;
}
