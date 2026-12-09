export type ResponseRewriteStyle =
  | "shorter"
  | "longer"
  | "simpler"
  | "professional";

export function rewriteResponseContent(
  original: string,
  style: ResponseRewriteStyle,
): string {
  const clean = original.trim();
  switch (style) {
    case "shorter": {
      const firstBlock = clean.split("\n\n").slice(0, 2).join("\n\n");
      return `${firstBlock}\n\n*(Condensed for quick reading.)*`;
    }
    case "longer":
      return `${clean}\n\n### Additional Context & Practical Checklist\n- Verify edge cases across desktop and narrow mobile viewports.\n- Keep interactions reversible with clear visual feedback.\n- Measure latency and refine typography hierarchy for effortless scanning.`;
    case "simpler":
      return `In plain terms:\n\n${clean
        .replace(/###\s+/g, "**")
        .replace(/\n\n/g, "**\n\n")}\n\n*(Simplified into direct everyday language.)*`;
    case "professional":
      return `**Executive Summary**\n\n${clean}\n\n---\n*Prepared with structured clarity for stakeholder review.*`;
  }
}

export function deriveConversationTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New chat";
  if (cleaned.length <= 42) return cleaned;
  return `${cleaned.slice(0, 39).trim()}...`;
}
