import { randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { OAuthDiscoveryState } from "@modelcontextprotocol/sdk/client/auth.js";
import type { McpConnectionPublic } from "@satyaki/types";
import {
  decryptJson,
  decryptJsonWithKeyStatus,
  encryptJson,
  type McpEncryptedPayload,
} from "./crypto.js";

export interface McpSecretData {
  bearerToken?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  oauthTokens?: OAuthTokens;
  oauthClientInfo?: OAuthClientInformationMixed;
  oauthCodeVerifier?: string;
  oauthDiscoveryState?: OAuthDiscoveryState;
}

export interface McpConnectionRecord extends McpConnectionPublic {
  encryptedSecrets?: McpEncryptedPayload;
}

export interface McpConnectionStore {
  list(): Promise<McpConnectionRecord[]>;
  get(id: string): Promise<McpConnectionRecord | null>;
  upsert(record: McpConnectionRecord): Promise<McpConnectionRecord>;
  delete(id: string): Promise<boolean>;
  flush?(): Promise<void>;
}

export function stripSecretsForPublic(
  record: McpConnectionRecord,
): McpConnectionPublic {
  const { encryptedSecrets: _ignored, ...pub } = record;
  return pub;
}

export function readSecretsFromRecord(
  record: McpConnectionRecord,
  secretKey?: string,
): McpSecretData {
  if (!record.encryptedSecrets) {
    return {};
  }
  return decryptJson<McpSecretData>(record.encryptedSecrets, secretKey);
}

export function readSecretsWithMigrationStatus(
  record: McpConnectionRecord,
  secretKey?: string,
): { secrets: McpSecretData; needsReencrypt: boolean } {
  if (!record.encryptedSecrets) {
    return { secrets: {}, needsReencrypt: false };
  }
  const { value, usedDevFallbackKey } = decryptJsonWithKeyStatus<McpSecretData>(
    record.encryptedSecrets,
    secretKey,
  );
  return { secrets: value, needsReencrypt: usedDevFallbackKey };
}

export function writeSecretsToRecord(
  record: McpConnectionRecord,
  secrets: McpSecretData,
  secretKey?: string,
): McpConnectionRecord {
  const hasAny =
    Boolean(secrets.bearerToken) ||
    Boolean(secrets.oauthTokens) ||
    Boolean(secrets.oauthClientInfo) ||
    Boolean(secrets.oauthCodeVerifier) ||
    Boolean(secrets.oauthDiscoveryState) ||
    Boolean(secrets.headers && Object.keys(secrets.headers).length > 0) ||
    Boolean(secrets.env && Object.keys(secrets.env).length > 0);

  return {
    ...record,
    hasCredentials:
      Boolean(secrets.bearerToken) ||
      Boolean(secrets.oauthTokens?.access_token) ||
      Boolean(secrets.headers && Object.keys(secrets.headers).length > 0) ||
      Boolean(secrets.env && Object.keys(secrets.env).length > 0),
    headerKeys: secrets.headers ? Object.keys(secrets.headers) : record.headerKeys,
    envKeys: secrets.env ? Object.keys(secrets.env) : record.envKeys,
    encryptedSecrets: hasAny ? encryptJson(secrets, secretKey) : undefined,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * In-memory connector store ideal for fast isolated unit and HTTP route tests.
 */
export class MemoryMcpConnectionStore implements McpConnectionStore {
  private readonly records = new Map<string, McpConnectionRecord>();

  async list(): Promise<McpConnectionRecord[]> {
    return Array.from(this.records.values());
  }

  async get(id: string): Promise<McpConnectionRecord | null> {
    return this.records.get(id) ?? null;
  }

  async upsert(record: McpConnectionRecord): Promise<McpConnectionRecord> {
    const cloned = structuredClone(record);
    this.records.set(record.id, cloned);
    return structuredClone(cloned);
  }

  async delete(id: string): Promise<boolean> {
    return this.records.delete(id);
  }
}

interface StoreFileEnvelope {
  version: 1;
  records: McpConnectionRecord[];
}

/**
 * Zero-config file-backed MCP connector store with serialized writes,
 * atomic rename replacement, and 0o600 permissions for encrypted secrets.
 */
export class FileMcpConnectionStore implements McpConnectionStore {
  private readonly filePath: string;
  private cache: Map<string, McpConnectionRecord> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private loadPromise: Promise<Map<string, McpConnectionRecord>> | null = null;

  constructor(filePath?: string) {
    this.filePath =
      filePath ??
      process.env.MCP_STORE_PATH ??
      resolve(process.cwd(), ".satyaki", "mcp-connectors.json");
  }

  private async ensureLoaded(): Promise<Map<string, McpConnectionRecord>> {
    if (this.cache) {
      return this.cache;
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = (async () => {
      const map = new Map<string, McpConnectionRecord>();
      try {
        const raw = await readFile(this.filePath, "utf8");
        const parsed = JSON.parse(raw) as StoreFileEnvelope;
        if (parsed && Array.isArray(parsed.records)) {
          for (const rec of parsed.records) {
            if (rec && typeof rec.id === "string") {
              map.set(rec.id, rec);
            }
          }
        }
      } catch (error) {
        const code =
          error && typeof error === "object" && "code" in error
            ? (error as { code?: string }).code
            : undefined;
        if (code !== "ENOENT") {
          throw error;
        }
      }
      this.cache = map;
      return map;
    })();

    try {
      return await this.loadPromise;
    } finally {
      this.loadPromise = null;
    }
  }

  private enqueueWrite(): Promise<void> {
    const run = async () => {
      const map = await this.ensureLoaded();
      const dir = dirname(this.filePath);
      await mkdir(dir, { recursive: true, mode: 0o700 });

      const envelope: StoreFileEnvelope = {
        version: 1,
        records: Array.from(map.values()),
      };
      const tmpPath = `${this.filePath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
      const content = `${JSON.stringify(envelope, null, 2)}\n`;

      try {
        await writeFile(tmpPath, content, { encoding: "utf8", mode: 0o600 });
        await rename(tmpPath, this.filePath);
        await chmod(this.filePath, 0o600).catch(() => {
          // Best-effort on Windows filesystems where POSIX bits are ignored
        });
      } catch (error) {
        await unlink(tmpPath).catch(() => {});
        throw error;
      }
    };

    const next = this.writeQueue.then(run, run);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  async list(): Promise<McpConnectionRecord[]> {
    await this.writeQueue;
    const map = await this.ensureLoaded();
    return Array.from(map.values()).map((r) => structuredClone(r));
  }

  async get(id: string): Promise<McpConnectionRecord | null> {
    await this.writeQueue;
    const map = await this.ensureLoaded();
    const found = map.get(id);
    return found ? structuredClone(found) : null;
  }

  async upsert(record: McpConnectionRecord): Promise<McpConnectionRecord> {
    const map = await this.ensureLoaded();
    const cloned = structuredClone(record);
    map.set(record.id, cloned);
    await this.enqueueWrite();
    return structuredClone(cloned);
  }

  async delete(id: string): Promise<boolean> {
    const map = await this.ensureLoaded();
    const existed = map.delete(id);
    if (existed) {
      await this.enqueueWrite();
    }
    return existed;
  }

  async flush(): Promise<void> {
    await this.writeQueue;
  }
}
