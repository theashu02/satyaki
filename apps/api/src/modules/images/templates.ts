import path from "node:path";
import {
  DEFAULT_IMAGE_MESH_PALETTE,
  IMAGE_TEMPLATE_CATEGORIES,
  type ImageTemplateCategory,
  type ImageTemplatesResponse,
} from "@satyaki/types/image-templates";
import type { ImageTemplateStore } from "@satyaki/db/images";
import {
  getApiPublicUrl,
  getImageTemplatesCdnUrl,
  getServerPort,
} from "../../config/env.js";

const TEMPLATE_PREFIX_RE = /^\/?images\/templates\//;
const HTTP_URL_RE = /^https?:\/\//i;
const LEADING_SLASHES_RE = /^\/+/;
const TRAILING_SLASHES_RE = /\/+$/;

const CONTENT_TYPE_BY_EXT: Readonly<Record<string, string>> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const TEMPLATE_ASSET_DIRS = [
  path.resolve(import.meta.dir, "../../../assets/images/templates"),
  path.resolve(import.meta.dir, "../assets/images/templates"),
] as const;

function extractTemplateFilename(imageSrc: string): string {
  return imageSrc
    .replace(TEMPLATE_PREFIX_RE, "")
    .replace(LEADING_SLASHES_RE, "");
}

function resolveRequestOrigin(request: Request): string {
  const requestUrl = new URL(request.url);
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const protocol =
    forwardedProto === "http" || forwardedProto === "https"
      ? `${forwardedProto}:`
      : requestUrl.protocol;
  return new URL(`${protocol}//${forwardedHost || requestUrl.host}`).origin;
}

function resolveTemplatesBaseUrl(
  cdnBaseUrl?: string,
  request?: Request,
): string {
  const explicit = (cdnBaseUrl ?? getImageTemplatesCdnUrl())
    ?.trim()
    .replace(TRAILING_SLASHES_RE, "");
  if (explicit) return explicit;

  const publicApiUrl = getApiPublicUrl();
  if (publicApiUrl) return `${publicApiUrl}/api/images/templates`;

  if (request) return `${resolveRequestOrigin(request)}/api/images/templates`;

  return `http://localhost:${getServerPort()}/api/images/templates`;
}

function resolveTemplateAssetUrl(
  imageSrc: string,
  normalizedBase: string,
): string {
  if (HTTP_URL_RE.test(imageSrc)) {
    return imageSrc;
  }
  return `${normalizedBase}/${extractTemplateFilename(imageSrc)}`;
}

export async function buildImageTemplatesResponse(params: {
  store: ImageTemplateStore;
  category?: ImageTemplateCategory | null;
  cdnBaseUrl?: string;
  request?: Request;
}): Promise<ImageTemplatesResponse> {
  const normalizedBase = resolveTemplatesBaseUrl(
    params.cdnBaseUrl,
    params.request,
  );
  const cards = await params.store.list(params.category);
  const items = cards.map((card) => ({
    ...card,
    imageSrc: resolveTemplateAssetUrl(card.imageSrc, normalizedBase),
  }));

  return {
    categories: [...IMAGE_TEMPLATE_CATEGORIES],
    defaultPalette: DEFAULT_IMAGE_MESH_PALETTE,
    items,
    total: items.length,
  };
}

export async function loadImageTemplateAsset(
  filename: string,
  store: ImageTemplateStore,
): Promise<{ file: ReturnType<typeof Bun.file>; contentType: string } | null> {
  if (!(await store.hasAsset(filename))) {
    return null;
  }
  const contentType =
    CONTENT_TYPE_BY_EXT[path.extname(filename).toLowerCase()] ?? "image/jpeg";

  for (const dir of TEMPLATE_ASSET_DIRS) {
    const filePath = path.join(dir, filename);
    const file = Bun.file(filePath);
    if (await file.exists()) {
      return { file, contentType };
    }
  }
  return null;
}
