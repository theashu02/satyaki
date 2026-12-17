import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { getDefaultOAuthCallbackUri } from "../core/config.js";
import { collectSecretStrings } from "../core/errors.js";
import { scrubMcpSecret } from "../core/redact.js";
import type { McpConnectionStore, OpenMcpClientResult } from "../core/types.js";
import type { RegisteredIntegrationsSnapshot } from "../registry.js";
import { createConnectorOAuthRuntime } from "./oauth.js";
import {
  readSecretsWithMigrationStatus,
  writeSecretsToRecord,
} from "./store.js";
import { openMcpClient } from "./transport.js";

export type OpenClientFn = typeof openMcpClient;

export interface ConnectorClientOptions {
  store: McpConnectionStore;
  registry: RegisteredIntegrationsSnapshot;
  secretKey?: string;
  fetchFn?: FetchLike;
  connectTimeoutMs?: number;
  openClient?: OpenClientFn;
}

/** Prepares persisted credentials and OAuth before opening a transport. */
export function createConnectorClientOpener(options: ConnectorClientOptions) {
  const { store, registry, secretKey, fetchFn } = options;
  const openClient = options.openClient ?? openMcpClient;
  const connectTimeoutMs = Math.max(500, options.connectTimeoutMs ?? 20_000);
  const stdioConnectTimeoutMs = Math.max(
    500,
    options.connectTimeoutMs ?? 90_000,
  );

  return async (
    id: string,
    signal: AbortSignal | undefined,
    onClose: () => void,
  ): Promise<OpenMcpClientResult> => {
    const record = await store.get(id);
    if (!record) throw new Error(`MCP connector '${id}' not found.`);

    const { secrets, needsReencrypt } = readSecretsWithMigrationStatus(
      record,
      secretKey,
    );
    if (needsReencrypt) {
      await store
        .upsert(writeSecretsToRecord(record, secrets, secretKey))
        .catch(() => {});
    }

    const oauthRuntime =
      record.authMode === "oauth"
        ? createConnectorOAuthRuntime({
            record,
            secrets,
            redirectUri: getDefaultOAuthCallbackUri(),
            store,
            secretKey,
            fetchFn,
            registry,
          })
        : undefined;

    try {
      return await openClient({
        record,
        secrets,
        authProvider: oauthRuntime?.provider,
        fetchFn: oauthRuntime?.compatFetch ?? fetchFn,
        connectTimeoutMs:
          record.transport === "stdio"
            ? stdioConnectTimeoutMs
            : connectTimeoutMs,
        signal,
        registry,
        onClose,
      });
    } catch (error) {
      const scrubbed = scrubMcpSecret(
        error instanceof Error
          ? error.message
          : "Failed to connect MCP server.",
        collectSecretStrings(secrets),
      );
      throw new Error(scrubbed, { cause: error });
    }
  };
}
