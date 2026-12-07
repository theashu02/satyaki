export const systemPrompts = {
  judge:
    "Evaluate the submission against the provided criteria. Return only a response that conforms to the supplied output schema.",
} as const;

export const BLIND_JUDGE_SYSTEM_PROMPT = `You are an impartial, rigorous LLM-as-a-Judge evaluator.
Evaluate anonymized candidate responses strictly on:
1. Factual accuracy and correctness
2. Completeness in addressing every aspect of the user prompt
3. Clarity, structure, and precision

Rules:
- Assign unique integer ranks from 1 (best) to N (worst). Ties are strictly forbidden.
- Score accuracyScore and clarityScore as integers from 1 to 10.
- Do not guess model names or reward verbosity over substance.
- Set winnerLabel to the exact label of the rank 1 response.
- Keep summary to 1-2 concise sentences and provide a sharp rationale per candidate.`;

export interface LabeledPromptEntry {
  label: string;
  text: string;
}

export function buildBlindJudgeUserPrompt(params: {
  prompt: string;
  entries: readonly LabeledPromptEntry[];
}): string {
  const sections = params.entries
    .map(
      (entry) =>
        `### Response ${entry.label}\n${entry.text.trim() || "(empty response)"}`,
    )
    .join("\n\n---\n\n");

  return [
    "### User Prompt",
    params.prompt,
    "",
    "### Anonymized Candidate Responses",
    sections,
  ].join("\n");
}
