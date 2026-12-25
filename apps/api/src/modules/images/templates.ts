import {
  buildImageTemplatesSeedResponse,
  type ImageInspirationCard,
  type ImageTemplateCategory,
  type ImageTemplatesResponse,
} from "@satyaki/types/image-templates";
import { getImageTemplatesCdnUrl } from "../../config/env.js";

const TEMPLATE_PREFIX_RE = /^\/?images\/templates\//;
const HTTP_URL_RE = /^https?:\/\//i;
const LEADING_SLASHES_RE = /^\/+/;
const TRAILING_SLASHES_RE = /\/+$/;

function resolveTemplateAssetUrl(
  imageSrc: string,
  normalizedBase: string,
): string {
  const filename = imageSrc.replace(TEMPLATE_PREFIX_RE, "");
  if (HTTP_URL_RE.test(filename)) {
    return filename;
  }
  return `${normalizedBase}/${filename.replace(LEADING_SLASHES_RE, "")}`;
}

export function buildImageTemplatesResponse(params?: {
  category?: ImageTemplateCategory | null;
  cdnBaseUrl?: string;
}): ImageTemplatesResponse {
  const base = buildImageTemplatesSeedResponse(params?.category);
  const normalizedBase = (params?.cdnBaseUrl ?? getImageTemplatesCdnUrl())
    ?.trim()
    .replace(TRAILING_SLASHES_RE, "");

  if (!normalizedBase) {
    return base;
  }

  const items: ImageInspirationCard[] = base.items.map((item) => ({
    ...item,
    imageSrc: resolveTemplateAssetUrl(item.imageSrc, normalizedBase),
  }));

  return {
    ...base,
    items,
    total: items.length,
  };
}
