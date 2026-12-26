import {
  DEFAULT_IMAGE_MESH_PALETTE,
  IMAGE_TEMPLATE_CATEGORIES,
  type ImageTemplatesResponse,
} from "@satyaki/types/image-templates";
import { api } from "@/lib/api/client";

const TEMPLATES_FETCH_TIMEOUT_MS = 1_500;

export async function fetchInitialImageTemplates(): Promise<ImageTemplatesResponse> {
  try {
    const response = await api.api.images.templates.get({
      query: {},
      fetch: {
        credentials: "omit",
        signal: AbortSignal.timeout(TEMPLATES_FETCH_TIMEOUT_MS),
      },
    });
    if (response.data) return response.data;
  } catch {
    // Let the client TanStack Query refetch when the API becomes reachable.
  }
  return {
    categories: [...IMAGE_TEMPLATE_CATEGORIES],
    defaultPalette: DEFAULT_IMAGE_MESH_PALETTE,
    items: [],
    total: 0,
  };
}
