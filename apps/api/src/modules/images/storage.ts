import { rm } from "node:fs/promises";
import path from "node:path";
import { S3Client } from "bun";
import { assertSafeStorageKey } from "@satyaki/db";
import {
  getApiPublicUrl,
  getLocalImageStorageDir,
  getServerPort,
  isLocalImageStorageAllowed,
  readOptionalS3Config,
  type S3StorageConfig,
} from "../../config/env.js";

const IMAGE_CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

let cachedClient: S3Client | null = null;
let cachedConfigHash: number | bigint | null = null;

function getS3Client(config: S3StorageConfig): S3Client {
  const hash = Bun.hash(
    `${config.endpoint}\0${config.bucket}\0${config.accessKeyId}\0${config.secretAccessKey}`,
  );
  if (!cachedClient || cachedConfigHash !== hash) {
    cachedClient = new S3Client({
      endpoint: config.endpoint,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      bucket: config.bucket,
    });
    cachedConfigHash = hash;
  }
  return cachedClient;
}

function resolveSafeLocalFilePath(normalizedKey: string): string {
  const baseDir = getLocalImageStorageDir();
  const resolved = path.resolve(baseDir, normalizedKey);
  if (resolved !== baseDir && !resolved.startsWith(`${baseDir}${path.sep}`)) {
    throw new Error("Resolved image storage path escapes storage root.");
  }
  return resolved;
}

export function inferContentTypeFromKey(key: string): string {
  const ext = path.extname(key).slice(1).toLowerCase();
  return IMAGE_CONTENT_TYPE_BY_EXT[ext] ?? "image/jpeg";
}

function getLocalImageBaseUrl(): string {
  const configured = getApiPublicUrl();
  if (configured) {
    return configured;
  }
  return `http://localhost:${getServerPort()}`;
}

export async function uploadGeneratedImage(
  buffer: Buffer,
  key: string,
  contentType = "image/jpeg",
): Promise<string> {
  const normalizedKey = assertSafeStorageKey(key);
  const config = readOptionalS3Config();

  if (config) {
    const s3 = getS3Client(config);
    await s3.write(normalizedKey, buffer, { type: contentType });
    return `${config.publicUrl}/${normalizedKey}`;
  }

  if (!isLocalImageStorageAllowed()) {
    throw new Error(
      "Missing S3 object storage environment variables and local image storage is disabled.",
    );
  }

  const filePath = resolveSafeLocalFilePath(normalizedKey);
  // Bun.write creates parent directories automatically.
  await Bun.write(filePath, buffer);
  const imageId = path.basename(normalizedKey, path.extname(normalizedKey));
  return `${getLocalImageBaseUrl()}/api/images/${encodeURIComponent(imageId)}/file`;
}

export async function readGeneratedImage(
  key: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const normalizedKey = assertSafeStorageKey(key);
  const config = readOptionalS3Config();

  if (config) {
    const s3 = getS3Client(config);
    const file = s3.file(normalizedKey);
    if (!(await file.exists())) return null;
    return {
      bytes: await file.bytes(),
      contentType: file.type || inferContentTypeFromKey(normalizedKey),
    };
  }

  const filePath = resolveSafeLocalFilePath(normalizedKey);
  const file = Bun.file(filePath);
  if (!(await file.exists())) return null;
  return {
    bytes: await file.bytes(),
    contentType: inferContentTypeFromKey(normalizedKey),
  };
}

export async function deleteGeneratedImage(key: string): Promise<void> {
  const normalizedKey = assertSafeStorageKey(key);
  const config = readOptionalS3Config();

  if (config) {
    const s3 = getS3Client(config);
    await s3.delete(normalizedKey);
    return;
  }

  const filePath = resolveSafeLocalFilePath(normalizedKey);
  await rm(filePath, { force: true });
}
