import {
  buildImageTemplatesSeedResponse,
  type ImageInspirationCard,
  type ImageTemplateCategory,
  type ImageTemplatesResponse,
} from "@satyaki/types/image-templates";
import { getImageTemplatesCdnUrl } from "../../config/env.js";

function resolveTemplateAssetUrl(
  imageSrc: string,
  cdnBaseUrl: string | undefined,
): string {
  const normalizedBase = cdnBaseUrl?.trim().replace(/\/+$/, "");
  if (!normalizedBase) {
    return imageSrc;
  }
  const filename = imageSrc.replace(/^\/?images\/templates\//, "");
  if (/^https?:\/\//i.test(filename)) {
    return filename;
  }
  return `${normalizedBase}/${filename.replace(/^\/+/, "")}`;
}

export function buildImageTemplatesResponse(params?: {
  category?: ImageTemplateCategory | null;
  cdnBaseUrl?: string;
}): ImageTemplatesResponse {
  const base = buildImageTemplatesSeedResponse(params?.category);
  const cdnBaseUrl = params?.cdnBaseUrl ?? getImageTemplatesCdnUrl();

  if (!cdnBaseUrl) {
    return base;
  }

  const items: ImageInspirationCard[] = base.items.map((item) => ({
    ...item,
    imageSrc: resolveTemplateAssetUrl(item.imageSrc, cdnBaseUrl),
  }));

  return {
    ...base,
    items,
    total: items.length,
  };
}
