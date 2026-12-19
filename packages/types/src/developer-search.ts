import { createPromptMentionHelpers } from "@satyaki/types/prompt-mentions";

export const DEVELOPER_SEARCH_PROVIDER_ID = "firecrawl-developer";
export const DEVELOPER_SEARCH_TOKEN = "@Developer";
export const MAX_DEVELOPER_QUERY_CHARS = 400;

export type DeveloperResultKind =
  | "doc"
  | "readme"
  | "issue"
  | "pull_request"
  | "web";

export interface DeveloperPassageItem {
  text: string;
  citationUrl?: string;
  truncated?: boolean;
  fullTokensEst?: number;
}

export interface DeveloperSearchItem {
  id: string;
  kind: DeveloperResultKind;
  url: string;
  title: string;
  passages: DeveloperPassageItem[];
  license?: string;
}

const developerMentionHelpers = createPromptMentionHelpers({
  pattern: /(?:^|\s)@Developer(?=\s|$|[.,;:!?])/,
  maxQueryChars: MAX_DEVELOPER_QUERY_CHARS,
});

export const hasDeveloperMention = developerMentionHelpers.hasMention;
export const stripDeveloperMentions = developerMentionHelpers.stripMentions;
export const extractDeveloperQuery = developerMentionHelpers.extractQuery;
