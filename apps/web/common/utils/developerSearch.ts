import {
  DEVELOPER_SEARCH_PROVIDER_ID,
  extractDeveloperQuery,
  hasDeveloperMention,
  stripDeveloperMentions,
} from "@satyaki/types/developer-search";

export {
  DEVELOPER_SEARCH_PROVIDER_ID,
  extractDeveloperQuery as cleanDeveloperQuery,
  hasDeveloperMention,
  stripDeveloperMentions,
};

export const FIRECRAWL_DEVELOPER_PROVIDER = DEVELOPER_SEARCH_PROVIDER_ID;
