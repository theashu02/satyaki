import { z } from "zod";

export const judgeInputSchema = z.object({
  submission: z.string().min(1),
  criteria: z.string().min(1),
});

export const judgeOutputSchema = z.object({
  score: z.number().min(0).max(1),
  reasoning: z.string().min(1),
});

export type JudgeInput = z.infer<typeof judgeInputSchema>;
export type JudgeOutput = z.infer<typeof judgeOutputSchema>;

function toNonEmptyEnumTuple(
  labels: readonly string[],
): [string, ...string[]] {
  const [first, ...rest] = labels;
  if (!first) {
    throw new Error("createJudgeSchema requires at least one candidate label.");
  }
  return [first, ...rest];
}

export function createJudgeSchema(labels: readonly string[]) {
  const labelTuple = toNonEmptyEnumTuple(labels);
  const labelEnum = z.enum(labelTuple);
  const candidateCount = labelTuple.length;

  return z.object({
    winnerLabel: labelEnum.describe("Exact label of the highest-ranked candidate."),
    summary: z
      .string()
      .min(1)
      .describe("A concise 1-2 sentence verdict explaining why the winner stands out."),
    rankings: z
      .array(
        z.object({
          label: labelEnum,
          rank: z.number().int().min(1).max(candidateCount),
          accuracyScore: z.number().int().min(1).max(10),
          clarityScore: z.number().int().min(1).max(10),
          rationale: z.string().min(1),
        }),
      )
      .length(candidateCount)
      .describe("Unique integer rankings from 1 (best) to N (worst) with no ties."),
  });
}

export type BlindJudgeSchemaOutput = z.infer<
  ReturnType<typeof createJudgeSchema>
>;
