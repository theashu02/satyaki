import { mkdir, rm } from "node:fs/promises";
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
let cachedConfigSignature: string | null = null;

function getS3Client(config: S3StorageConfig): S3Client {
  const signature = `${config.endpoint}|${config.bucket}|${config.accessKeyId}|${config.secretAccessKey}`;
  if (!cachedClient || cachedConfigSignature !== signature) {
    cachedClient = new S3Client({
      endpoint: config.endpoint,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      bucket: config.bucket,
    });
    cachedConfigSignature = signature;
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

export function isS3ImageStorageConfigured(): boolean {
  return readOptionalS3Config() !== null;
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
  await mkdir(path.dirname(filePath), { recursive: true });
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
    const exists = await file.exists();
    if (!exists) return null;
    const arrayBuffer = await file.arrayBuffer();
    return {
      bytes: new Uint8Array(arrayBuffer),
      contentType: file.type || inferContentTypeFromKey(normalizedKey),
    };
  }

  const filePath = resolveSafeLocalFilePath(normalizedKey);
  const file = Bun.file(filePath);
  if (!(await file.exists())) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    bytes,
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
