import { extractDeveloperQuery, hasDeveloperMention } from "@satyaki/types/developer-search";
import {
  extractResearchPaperQuery,
  hasResearchPaperMention,
} from "@satyaki/types/research-paper";

export function hasSendablePromptText(rawPrompt: string): boolean {
  const trimmed = rawPrompt.trim();
  if (!trimmed) return false;
  if (hasResearchPaperMention(trimmed)) {
    return extractResearchPaperQuery(trimmed).length > 0;
  }
  if (hasDeveloperMention(trimmed)) {
    return extractDeveloperQuery(trimmed).length > 0;
  }
  return true;
}
