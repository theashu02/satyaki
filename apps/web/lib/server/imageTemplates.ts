import {
  buildImageTemplatesSeedResponse,
  type ImageTemplatesResponse,
} from "@satyaki/types/image-templates";
import { API_URL } from "@/lib/api/client";

const TEMPLATES_FETCH_TIMEOUT_MS = 1_500;
const TEMPLATES_REVALIDATE_SECONDS = 300;

function isValidTemplatesResponse(
  value: unknown,
): value is ImageTemplatesResponse {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<ImageTemplatesResponse>;
  return (
    Array.isArray(candidate.categories) &&
    Array.isArray(candidate.items) &&
    candidate.items.length > 0 &&
    typeof candidate.defaultPalette === "object" &&
    candidate.defaultPalette !== null
  );
}

/*
 * Prefetches image inspiration templates on the server from the Elysia API
 * with ISR caching. Falls back to the shared seed catalog when the API is
 * offline (for example during `next build` static generation).
 */
export async function fetchInitialImageTemplates(): Promise<ImageTemplatesResponse> {
  const endpoint = `${API_URL.replace(/\/+$/, "")}/api/images/templates`;
  try {
    const response = await fetch(endpoint, {
      next: { revalidate: TEMPLATES_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TEMPLATES_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return buildImageTemplatesSeedResponse();
    }
    const payload: unknown = await response.json();
    return isValidTemplatesResponse(payload)
      ? payload
      : buildImageTemplatesSeedResponse();
  } catch {
    return buildImageTemplatesSeedResponse();
  }
}
