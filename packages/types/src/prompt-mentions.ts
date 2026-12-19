const CONTEXT_HEADER_RE =
  /^\[(?:Persona|User instructions|Preferred tool focus)[^\]]*\]:?.*$/gim;
const LEADING_QUERY_PUNCTUATION_RE = /^[:,\-]+\s*/;

export interface PromptMentionHelpers {
  hasMention: (text: string) => boolean;
  stripMentions: (rawPrompt: string) => string;
  extractQuery: (rawPrompt: string, maxChars?: number) => string;
}

export function createPromptMentionHelpers(config: {
  pattern: RegExp;
  maxQueryChars: number;
}): PromptMentionHelpers {
  const testRe = new RegExp(config.pattern.source, "i");
  const globalRe = new RegExp(config.pattern.source, "gi");

  const hasMention = (text: string): boolean => {
    if (!text || !text.includes("@")) return false;
    return testRe.test(text);
  };

  const stripMentions = (rawPrompt: string): string => {
    if (!rawPrompt) return "";
    return rawPrompt
      .replace(globalRe, " ")
      .replace(/\s+([.,;:!?])/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  };

  const extractQuery = (
    rawPrompt: string,
    maxChars = config.maxQueryChars,
  ): string => {
    if (!rawPrompt) return "";
    const stripped = stripMentions(rawPrompt.replace(CONTEXT_HEADER_RE, " "))
      .replace(LEADING_QUERY_PUNCTUATION_RE, "")
      .trim();
    if (stripped.length <= maxChars) return stripped;
    return stripped.slice(0, maxChars).trim();
  };

  return { hasMention, stripMentions, extractQuery };
}
