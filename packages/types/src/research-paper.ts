import { createPromptMentionHelpers } from "@satyaki/types/prompt-mentions";

export const RESEARCH_PAPER_PROVIDER_ID = "firecrawl-research";
export const RESEARCH_PAPER_TOKEN = "@Research Paper";
export const MAX_RESEARCH_QUERY_CHARS = 400;

const researchMentionHelpers = createPromptMentionHelpers({
  pattern: /(?:^|\s)@Research[\s-]*Papers?(?=\s|$|[.,;:!?])/,
  maxQueryChars: MAX_RESEARCH_QUERY_CHARS,
});

export const hasResearchPaperMention = researchMentionHelpers.hasMention;
export const stripResearchPaperMentions = researchMentionHelpers.stripMentions;
export const extractResearchPaperQuery = researchMentionHelpers.extractQuery;
