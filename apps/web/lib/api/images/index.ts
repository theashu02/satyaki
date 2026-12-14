import type { GenerateImageRequest } from "@satyaki/types";
import { api } from "../client";

export async function postImageGenerateStream(params: {
  body: GenerateImageRequest;
  signal?: AbortSignal;
}) {
  const response = await api.api.images.generate.post(params.body, {
    fetch: { signal: params.signal },
  });
  if (response.error) {
    throw new Error(`Image generation failed (${response.status})`);
  }
  return response.data;
}
