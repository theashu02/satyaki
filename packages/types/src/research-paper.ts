export const RESEARCH_PAPER_PROVIDER_ID = "firecrawl-research";
export const RESEARCH_PAPER_TOKEN = "@Research Paper";
export const MAX_RESEARCH_QUERY_CHARS = 400;

const RESEARCH_PAPER_MENTION_PATTERN =
  /(?:^|\s)@Research[\s-]*Papers?(?=\s|$|[.,;:!?])/i;
const RESEARCH_PAPER_MENTION_GLOBAL_RE = new RegExp(
  RESEARCH_PAPER_MENTION_PATTERN.source,
  "gi",
);
const RESEARCH_PAPER_CONTEXT_HEADER_RE =
  /^\[(?:Persona|User instructions|Preferred tool focus)[^\]]*\]:?.*$/gim;
const LEADING_QUERY_PUNCTUATION_RE = /^[:,\-]+\s*/;

export function hasResearchPaperMention(text: string): boolean {
  if (!text || !text.includes("@")) return false;
  return RESEARCH_PAPER_MENTION_PATTERN.test(text);
}

export function stripResearchPaperMentions(rawPrompt: string): string {
  if (!rawPrompt) return "";
  return rawPrompt
    .replace(RESEARCH_PAPER_MENTION_GLOBAL_RE, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractResearchPaperQuery(
  rawPrompt: string,
  maxChars = MAX_RESEARCH_QUERY_CHARS,
): string {
  if (!rawPrompt) return "";
  const stripped = stripResearchPaperMentions(
    rawPrompt.replace(RESEARCH_PAPER_CONTEXT_HEADER_RE, " "),
  )
    .replace(LEADING_QUERY_PUNCTUATION_RE, "")
    .trim();

  if (stripped.length <= maxChars) return stripped;
  return stripped.slice(0, maxChars).trim();
}
