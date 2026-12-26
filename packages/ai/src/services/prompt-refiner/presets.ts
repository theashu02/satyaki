export type PromptRefinerPreset =
  | "image-generate"
  | "image-edit"
  | "knowledge-base"
  | "general";

export const PROMPT_REFINER_PRESETS: Record<PromptRefinerPreset, string> = {
  "image-generate": `Rewrite the user's request as a clear, visually descriptive prompt for FLUX.2 text-to-image generation. Preserve the user's subject, intent, and specified details. Where useful, describe the composition, camera framing, lighting, visual style, color palette, and mood. Add creative details only when they support the request and do not contradict it. Keep the prompt under 120 words. Return only the refined prompt as a single paragraph, with no quotes, preamble, or Markdown.`.trim(),

  "image-edit": `Rewrite the user's request as a precise image-editing instruction for FLUX.2 using the provided reference image. Clearly describe what to change, add, remove, or restyle. Identify the relevant subject or area when possible, and preserve all other details unless the user requests otherwise. Do not assume details that are not provided or visible. Keep the instruction under 100 words. Return only the refined instruction as a single paragraph, with no quotes, preamble, or Markdown.`.trim(),

  "knowledge-base": `Rewrite the user's question as a clear, standalone query for searching a document knowledge base. Use available context to resolve references such as pronouns when the intended meaning is clear. Preserve important names, domain terminology, dates, and constraints. Do not invent missing information or answer the question. Keep the query concise. Return only the refined query, with no quotes, preamble, or Markdown.`.trim(),

  "general": `Rewrite the user's prompt to make it clear, specific, and actionable. Preserve the user's original intent, requirements, constraints, and requested output format. Organize the request logically and clarify wording without adding unsupported facts, changing the scope, or answering the prompt. Return only the refined prompt, with no preamble or surrounding quotes. Use Markdown only when it helps organize the refined prompt.`.trim(),
};