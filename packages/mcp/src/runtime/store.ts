import type { McpConnectionPublic } from "@satyaki/types";
import { decryptJsonWithKeyStatus, encryptJson } from "../core/crypto.js";
import type {
  McpConnectionRecord,
  McpConnectionStore,
  McpSecretData,
} from "../core/types.js";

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
  return readSecretsWithMigrationStatus(record, secretKey).secrets;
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
  const hasHeaders = Boolean(
    secrets.headers && Object.keys(secrets.headers).length > 0,
  );
  const hasEnv = Boolean(secrets.env && Object.keys(secrets.env).length > 0);
  const hasAny =
    Boolean(secrets.bearerToken) ||
    Boolean(secrets.oauthTokens) ||
    Boolean(secrets.oauthClientInfo) ||
    Boolean(secrets.oauthCodeVerifier) ||
    Boolean(secrets.oauthDiscoveryState) ||
    hasHeaders ||
    hasEnv;

  return {
    ...record,
    hasCredentials:
      Boolean(secrets.bearerToken) ||
      Boolean(secrets.oauthTokens?.access_token) ||
      hasHeaders ||
      hasEnv,
    headerKeys: secrets.headers
      ? Object.keys(secrets.headers)
      : record.headerKeys,
    envKeys: secrets.env ? Object.keys(secrets.env) : record.envKeys,
    encryptedSecrets: hasAny ? encryptJson(secrets, secretKey) : undefined,
    updatedAt: new Date().toISOString(),
  };
}

export class MemoryMcpConnectionStore implements McpConnectionStore {
  private readonly records = new Map<string, McpConnectionRecord>();

  async list(): Promise<McpConnectionRecord[]> {
    return Array.from(this.records.values(), (record) =>
      structuredClone(record),
    );
  }

  async get(id: string): Promise<McpConnectionRecord | null> {
    const record = this.records.get(id);
    return record ? structuredClone(record) : null;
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
