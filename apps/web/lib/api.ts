import { treaty, type Treaty } from "@elysiajs/eden";
import type { App } from "@satyaki/api";
import type {
  CompareRequest,
  GenerateImageRequest,
  ImageEditRequest,
  ImageEditResponse,
} from "@satyaki/types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const api: Treaty.Create<App> = treaty<App>(API_URL, {
  fetch: { credentials: "include" },
  throwHttpError: true,
});

export type ApiHealthData = NonNullable<
  Awaited<ReturnType<typeof api.api.health.get>>["data"]
>;

export async function getApiHealth(
  signal?: AbortSignal,
): Promise<ApiHealthData> {
  const response = await api.api.health.get({ fetch: { signal } });
  if (response.error) {
    throw new Error(`API health request failed (${response.status})`);
  }
  return response.data;
}

export async function postCompareStream(params: {
  body: CompareRequest;
  signal?: AbortSignal;
}) {
  const response = await api.api.compare.post(params.body, {
    fetch: { signal: params.signal },
  });
  if (response.error) {
    throw new Error(`Compare request failed (${response.status})`);
  }
  return response.data;
}

export async function subscribeApiEvents(signal?: AbortSignal) {
  const response = await api.api.events.get({ fetch: { signal } });
  if (response.error) {
    throw new Error(`Events stream failed (${response.status})`);
  }
  return response.data;
}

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

export async function postImageEdit(params: {
  body: ImageEditRequest;
  signal?: AbortSignal;
}): Promise<ImageEditResponse> {
  const response = await fetch(`${API_URL}/api/images/edit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    signal: params.signal,
    body: JSON.stringify(params.body),
  });

  if (response.status === 404) {
    throw new Error(
      "Image editing API (/api/images/edit) is not mounted on the backend yet. Configure the Nano Banana 3 edit endpoint or submit a fresh text prompt to generate via /api/images/generate.",
    );
  }

  if (!response.ok) {
    let message = `Image edit request failed (${response.status})`;
    try {
      const data = (await response.json()) as {
        message?: string;
        error?: string;
      };
      if (data.message || data.error) {
        message = data.message ?? data.error ?? message;
      }
    } catch {
      // Fall back to status-based message when response body is non-JSON
    }
    throw new Error(message);
  }

  return (await response.json()) as ImageEditResponse;
}
