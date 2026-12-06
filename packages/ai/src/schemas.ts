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
