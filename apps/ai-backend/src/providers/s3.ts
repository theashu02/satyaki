import { S3Client } from "bun";
import { requireEnvKey } from "../config/env";
import { BadRequestError } from "../lib/utils";
import { withLogging } from "../logger";

export const IMAGE_ASPECT_RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4"] as const;
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];
export type ImageMimeType = "image/png" | "image/jpeg" | "image/webp";
export type ImageExtension = "png" | "jpg" | "webp";

export interface DetectedImageFormat {
  contentType: ImageMimeType;
  ext: ImageExtension;
}

const SAFE_KEY_RE = /^[a-zA-Z0-9/_.-]+$/;
const UNSAFE_SEGMENT_RE = /(^\/|\/$|\.\.|\/\/)/;
const MAX_JPEG_HEADER_SCAN_BYTES = 262_144; // 256 KB header bound

const RATIO_TARGETS: ReadonlyArray<readonly [ImageAspectRatio, number]> = [
  ["1:1", 1],
  ["16:9", 16 / 9],
  ["9:16", 9 / 16],
  ["4:3", 4 / 3],
  ["3:4", 3 / 4],
];

let client: S3Client | null = null;

function getS3Client(): S3Client {
  client ??= new S3Client({
    endpoint: requireEnvKey("S3_ENDPOINT"),
    accessKeyId: requireEnvKey("S3_ACCESS_KEY_ID"),
    secretAccessKey: requireEnvKey("S3_SECRET_ACCESS_KEY"),
    bucket: requireEnvKey("S3_BUCKET"),
  });
  return client;
}

function sanitizeUserSegment(userId: string): string {
  return userId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "user";
}

export function detectImageFormat(bytes: Uint8Array): DetectedImageFormat | null {
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { contentType: "image/png", ext: "png" };
  }
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { contentType: "image/webp", ext: "webp" };
  }
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: "image/jpeg", ext: "jpg" };
  }
  return null;
}

export function detectImageDimensions(
  bytes: Uint8Array,
  ext: ImageExtension,
): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (ext === "png" && bytes.byteLength >= 24) {
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (ext === "webp" && bytes.byteLength >= 30) {
    const chunk = String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!);
    if (chunk === "VP8 ") {
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      };
    }
    if (chunk === "VP8L") {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") {
      const width = (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)) + 1;
      const height = (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)) + 1;
      return { width, height };
    }
  }

  if (ext === "jpg" && bytes.byteLength >= 4) {
    const limit = Math.min(bytes.byteLength, MAX_JPEG_HEADER_SCAN_BYTES);
    let offset = 2;
    while (offset + 9 < limit) {
      if (bytes[offset] !== 0xff) break;
      while (offset < limit && bytes[offset] === 0xff) offset++;
      if (offset + 7 >= limit) break;

      const marker = bytes[offset]!;
      offset++;

      // Stop before SOS compressed scan data or EOI
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) continue;

      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        const height = view.getUint16(offset + 3, false);
        const width = view.getUint16(offset + 5, false);
        return width > 0 && height > 0 ? { width, height } : null;
      }

      const segLen = view.getUint16(offset, false);
      if (segLen < 2) break;
      offset += segLen;
    }
  }

  return null;
}

export function inferAspectRatio(bytes: Uint8Array, ext: ImageExtension): ImageAspectRatio {
  const dims = detectImageDimensions(bytes, ext);
  if (!dims) return "1:1";

  const actual = dims.width / dims.height;
  let best: ImageAspectRatio = "1:1";
  let bestDiff = Infinity;

  for (const [ratio, target] of RATIO_TARGETS) {
    const diff = Math.abs(Math.log(actual / target));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = ratio;
    }
  }
  return best;
}

export function assertSafeImageKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed || !SAFE_KEY_RE.test(trimmed) || UNSAFE_SEGMENT_RE.test(trimmed)) {
    throw new BadRequestError("Invalid imageKey");
  }
  return trimmed;
}

export function assertUserImageKey(key: string, userId: string): string {
  const safeKey = assertSafeImageKey(key);
  if (!safeKey.startsWith(`images/${sanitizeUserSegment(userId)}/`)) {
    throw new BadRequestError("imageKey does not belong to the current user");
  }
  return safeKey;
}

export const putImageObject = withLogging(
  "s3.putImage",
  async (userId: string, bytes: Uint8Array, format: DetectedImageFormat) => {
    const imageId = crypto.randomUUID();
    const imageKey = `images/${sanitizeUserSegment(userId)}/${imageId}.${format.ext}`;
    const rawBase = requireEnvKey("S3_PUBLIC_URL");
    const publicBase = rawBase.endsWith("/") ? rawBase.slice(0, -1) : rawBase;

    await getS3Client().write(imageKey, bytes, { type: format.contentType });

    return {
      imageId,
      imageKey,
      imageUrl: `${publicBase}/${imageKey}`,
      contentType: format.contentType,
    };
  },
  (userId, bytes, format) => ({ userId, bytes: bytes.byteLength, ext: format.ext }),
);

export const getImageObject = withLogging(
  "s3.getImage",
  async (key: string): Promise<{ bytes: Uint8Array; format: DetectedImageFormat } | null> => {
    const safeKey = assertSafeImageKey(key);
    let bytes: Uint8Array;
    try {
      bytes = await getS3Client().file(safeKey).bytes();
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === "NoSuchKey" || code === "ERR_S3_MISSING_KEY" || code === "404") return null;
      if (error instanceof Error && /NoSuchKey|not found|404/i.test(error.message)) return null;
      throw error;
    }

    const format = detectImageFormat(bytes) ?? { contentType: "image/png", ext: "png" };
    return { bytes, format };
  },
  (key) => ({ key }),
);

export const deleteImageObject = withLogging(
  "s3.deleteImage",
  async (key: string): Promise<void> => {
    await getS3Client().delete(assertSafeImageKey(key));
  },
  (key) => ({ key }),
);
