import {
  extractResearchPaperQuery,
  hasResearchPaperMention,
  RESEARCH_PAPER_PROVIDER_ID,
  stripResearchPaperMentions,
} from "@satyaki/types/research-paper";

export {
  extractResearchPaperQuery as cleanResearchPaperQuery,
  hasResearchPaperMention,
  RESEARCH_PAPER_PROVIDER_ID as FIRECRAWL_RESEARCH_PROVIDER,
  stripResearchPaperMentions,
};

export function hasSendablePromptText(rawPrompt: string): boolean {
  const trimmed = rawPrompt.trim();
  if (!trimmed) return false;
  if (hasResearchPaperMention(trimmed)) {
    return extractResearchPaperQuery(trimmed).length > 0;
  }
  return true;
}

export function formatResearchPaperIdBadge(primaryId: string): string {
  const trimmed = primaryId.trim();
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("arxiv:")) {
    return `arXiv:${trimmed.slice(6).trim()}`;
  }
  if (lower.startsWith("pmid:")) {
    return `PMID:${trimmed.slice(5).trim()}`;
  }
  if (lower.startsWith("pmcid:")) {
    return `PMCID:${trimmed.slice(6).trim()}`;
  }
  if (lower.startsWith("doi:")) {
    return `DOI:${trimmed.slice(4).trim()}`;
  }
  return trimmed;
}

export function formatResearchPaperAuthors(
  authors: readonly string[],
  maxVisible = 3,
): string {
  if (authors.length === 0) return "";
  if (authors.length <= maxVisible) {
    return authors.join(", ");
  }
  return `${authors.slice(0, maxVisible).join(", ")} +${authors.length - maxVisible}`;
}

export function formatResearchPaperScore(score?: number): string | undefined {
  if (typeof score !== "number" || !Number.isFinite(score) || score <= 0) {
    return undefined;
  }
  if (score <= 1) {
    const pct = Math.round(score * 100);
    return pct > 0 ? `${pct}%` : undefined;
  }
  return score.toFixed(2);
}
