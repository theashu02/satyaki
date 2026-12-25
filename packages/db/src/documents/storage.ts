import { randomBytes } from "node:crypto";
import { rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { S3Client } from "bun";

const TEXT_ENCODER = new TextEncoder();

export interface DocumentStorageObjectStat {
  size: number;
  exists: boolean;
}

export interface DocumentStorageAdapter {
  readonly backend: "local" | "s3";
  generateOpaqueKey(prefix: string, ext: string): string;
  putBytes(key: string, bytes: Uint8Array, contentType?: string): Promise<void>;
  getBytes(key: string): Promise<Uint8Array>;
  getByteRange(
    key: string,
    start: number,
    endInclusive: number,
  ): Promise<{ bytes: Uint8Array; totalSize: number }>;
  stat(key: string): Promise<DocumentStorageObjectStat>;
  delete(key: string): Promise<void>;
  putJson(key: string, value: unknown): Promise<void>;
  getJson<T>(key: string): Promise<T>;
}

const SAFE_KEY_SEGMENT_RE = /^[a-zA-Z0-9._/-]+$/;

export function assertSafeStorageKey(key: string): string {
  const normalized = key.replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.length > 512 ||
    normalized.includes("..") ||
    normalized.includes("\\") ||
    !SAFE_KEY_SEGMENT_RE.test(normalized)
  ) {
    throw new Error("Invalid opaque storage key.");
  }
  return normalized;
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
}

function makeOpaqueKey(prefix: string, ext: string): string {
  const safePrefix = prefix
    .replace(/[^a-zA-Z0-9/_-]/g, "")
    .replace(/^\/+|\/+$/g, "");
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "bin";
  const token = randomBytes(18).toString("hex");
  return `${safePrefix}/${token}.${safeExt}`;
}

function clampByteRange(
  totalSize: number,
  start: number,
  endInclusive: number,
): { start: number; endExclusive: number; empty: boolean } {
  if (totalSize <= 0) {
    return { start: 0, endExclusive: 0, empty: true };
  }
  const maxIndex = totalSize - 1;
  const clampedStart = Math.max(0, Math.min(start, maxIndex));
  const clampedEnd = Math.max(clampedStart, Math.min(endInclusive, maxIndex));
  return { start: clampedStart, endExclusive: clampedEnd + 1, empty: false };
}

export class LocalDocumentStorageAdapter implements DocumentStorageAdapter {
  readonly backend = "local" as const;
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolvePath(key: string): string {
    const safeKey = assertSafeStorageKey(key);
    const full = path.resolve(this.rootDir, safeKey);
    const rel = path.relative(this.rootDir, full);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new Error("Storage key escapes root directory.");
    }
    return full;
  }

  generateOpaqueKey(prefix: string, ext: string): string {
    return makeOpaqueKey(prefix, ext);
  }

  async putBytes(
    key: string,
    bytes: Uint8Array,
    _contentType?: string,
  ): Promise<void> {
    void _contentType;
    const targetPath = this.resolvePath(key);
    const tmpPath = `${targetPath}.${randomBytes(6).toString("hex")}.tmp`;
    try {
      await Bun.write(tmpPath, bytes);
      await rename(tmpPath, targetPath);
    } catch (error) {
      await rm(tmpPath, { force: true }).catch(() => {});
      throw error;
    }
  }

  async getBytes(key: string): Promise<Uint8Array> {
    return Bun.file(this.resolvePath(key)).bytes();
  }

  async getByteRange(
    key: string,
    start: number,
    endInclusive: number,
  ): Promise<{ bytes: Uint8Array; totalSize: number }> {
    const targetPath = this.resolvePath(key);
    const info = await stat(targetPath);
    const range = clampByteRange(info.size, start, endInclusive);
    if (range.empty) {
      return { bytes: new Uint8Array(0), totalSize: info.size };
    }
    const bytes = await Bun.file(targetPath)
      .slice(range.start, range.endExclusive)
      .bytes();
    return { bytes, totalSize: info.size };
  }

  async stat(key: string): Promise<DocumentStorageObjectStat> {
    const targetPath = this.resolvePath(key);
    try {
      const info = await stat(targetPath);
      return { exists: info.isFile(), size: info.size };
    } catch {
      return { exists: false, size: 0 };
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolvePath(key), { force: true });
  }

  async putJson(key: string, value: unknown): Promise<void> {
    await this.putBytes(key, TEXT_ENCODER.encode(JSON.stringify(value)));
  }

  async getJson<T>(key: string): Promise<T> {
    return (await Bun.file(this.resolvePath(key)).json()) as T;
  }
}

export class S3DocumentStorageAdapter implements DocumentStorageAdapter {
  readonly backend = "s3" as const;
  private readonly client: S3Client;

  constructor(options: {
    endpoint: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
  }) {
    this.client = new S3Client({
      endpoint: options.endpoint.replace(/\/+$/, ""),
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
      bucket: options.bucket,
    });
  }

  generateOpaqueKey(prefix: string, ext: string): string {
    return makeOpaqueKey(prefix, ext);
  }

  async putBytes(
    key: string,
    bytes: Uint8Array,
    contentType = "application/octet-stream",
  ): Promise<void> {
    const safeKey = assertSafeStorageKey(key);
    await this.client.write(safeKey, bytes, { type: contentType });
  }

  async getBytes(key: string): Promise<Uint8Array> {
    const safeKey = assertSafeStorageKey(key);
    return this.client.file(safeKey).bytes();
  }

  async getByteRange(
    key: string,
    start: number,
    endInclusive: number,
  ): Promise<{ bytes: Uint8Array; totalSize: number }> {
    const safeKey = assertSafeStorageKey(key);
    const file = this.client.file(safeKey);
    const info = await file.stat();
    const range = clampByteRange(info.size, start, endInclusive);
    if (range.empty) {
      return { bytes: new Uint8Array(0), totalSize: info.size };
    }
    const bytes = await file.slice(range.start, range.endExclusive).bytes();
    return { bytes, totalSize: info.size };
  }

  async stat(key: string): Promise<DocumentStorageObjectStat> {
    const safeKey = assertSafeStorageKey(key);
    try {
      const info = await this.client.file(safeKey).stat();
      return { exists: true, size: info.size };
    } catch {
      return { exists: false, size: 0 };
    }
  }

  async delete(key: string): Promise<void> {
    const safeKey = assertSafeStorageKey(key);
    try {
      await this.client.delete(safeKey);
    } catch {
      // Ignore missing objects on idempotent delete.
    }
  }

  async putJson(key: string, value: unknown): Promise<void> {
    await this.putBytes(
      key,
      TEXT_ENCODER.encode(JSON.stringify(value)),
      "application/json",
    );
  }

  async getJson<T>(key: string): Promise<T> {
    const safeKey = assertSafeStorageKey(key);
    return (await this.client.file(safeKey).json()) as T;
  }
}

function resolveDefaultLocalStorageDir(): string {
  const configured = process.env.PDF_STORAGE_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(import.meta.dir, "../../../..", ".data", "pdf-artifacts");
}

export function createDocumentStorageFromEnv(): DocumentStorageAdapter {
  const backend = process.env.PDF_STORAGE_BACKEND?.trim().toLowerCase();

  if (backend !== "local") {
    const endpoint = process.env.S3_ENDPOINT?.trim();
    const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
    const bucket = (process.env.PDF_S3_BUCKET ?? process.env.S3_BUCKET)?.trim();

    if (endpoint && accessKeyId && secretAccessKey && bucket) {
      return new S3DocumentStorageAdapter({
        endpoint,
        accessKeyId,
        secretAccessKey,
        bucket,
      });
    }
    if (backend === "s3") {
      throw new Error(
        "PDF_STORAGE_BACKEND=s3 requires S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and PDF_S3_BUCKET or S3_BUCKET.",
      );
    }
  }

  return new LocalDocumentStorageAdapter(resolveDefaultLocalStorageDir());
}
