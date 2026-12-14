import type { CompareRequest } from "@satyaki/types";
import { api } from "../client";

export async function postChatStream(params: {
  body: CompareRequest;
  signal?: AbortSignal;
}) {
  const response = await api.api.chat.post(params.body, {
    fetch: { signal: params.signal },
  });
  if (response.error) {
    throw new Error(`Chat request failed (${response.status})`);
  }
  return response.data;
}
