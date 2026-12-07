import type { JudgeRanking, JudgeVerdict } from "@satyaki/types";
import { Output, generateText } from "ai";
import {
  BLIND_JUDGE_SYSTEM_PROMPT,
  buildBlindJudgeUserPrompt,
} from "./prompts.js";
import { getModel } from "./registry.js";
import { createJudgeSchema } from "./schemas.js";

export interface BlindJudgeCandidate {
  label?: string;
  modelId: string;
  text: string;
}

export interface RunBlindJudgeOptions {
  prompt: string;
  judgeModelId: string;
  entries: readonly BlindJudgeCandidate[];
  abortSignal?: AbortSignal;
}

const DEFAULT_BLIND_LABELS = ["A", "B", "C", "D", "E", "F"] as const;

export async function runBlindJudge({
  prompt,
  judgeModelId,
  entries,
  abortSignal,
}: RunBlindJudgeOptions): Promise<JudgeVerdict> {
  if (entries.length === 0) {
    throw new Error("runBlindJudge requires at least one candidate entry.");
  }

  const normalizedEntries = entries.map((entry, index) => ({
    label: entry.label ?? DEFAULT_BLIND_LABELS[index] ?? `Option_${index + 1}`,
    modelId: entry.modelId,
    text: entry.text,
  }));

  const labelToModelId = new Map(
    normalizedEntries.map((entry) => [entry.label, entry.modelId]),
  );
  const labels = normalizedEntries.map((entry) => entry.label);
  const schema = createJudgeSchema(labels);

  const { output } = await generateText({
    model: getModel(judgeModelId),
    system: BLIND_JUDGE_SYSTEM_PROMPT,
    prompt: buildBlindJudgeUserPrompt({
      prompt,
      entries: normalizedEntries.map(({ label, text }) => ({ label, text })),
    }),
    output: Output.object({ schema }),
    maxOutputTokens: 700,
    abortSignal,
  });

  if (!output) {
    throw new Error("Blind judge did not return a structured evaluation.");
  }

  const rankings: JudgeRanking[] = output.rankings
    .map((item) => {
      const modelId = labelToModelId.get(item.label);
      if (!modelId) {
        throw new Error(`Judge returned unknown candidate label "${item.label}".`);
      }
      return {
        modelId,
        rank: item.rank,
        accuracyScore: item.accuracyScore,
        clarityScore: item.clarityScore,
        rationale: item.rationale,
      };
    })
    .sort((a, b) => a.rank - b.rank);

  const winnerModel =
    labelToModelId.get(output.winnerLabel) ?? rankings[0]?.modelId;

  if (!winnerModel) {
    throw new Error("Judge failed to select a valid winning model.");
  }

  return {
    judgeModel: judgeModelId,
    winnerModel,
    summary: output.summary,
    rankings,
  };
}
