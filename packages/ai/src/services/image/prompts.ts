export const IMAGE_REFINER_SYSTEM_PROMPT =
  "Rewrite the user's raw request into a single vivid, concise visual prompt optimized for a FLUX text-to-image model.\n" +
  "Include concrete subject details, composition and camera framing, lighting, artistic medium or photography style, color palette, and mood.\n" +
  "Keep the output under 120 words.\n" +
  "Return ONLY the refined prompt text as a single paragraph with no surrounding quotation marks, no preamble, and no markdown.";

export const FLUX_MODEL_ID = "@cf/black-forest-labs/flux-1-schnell";
