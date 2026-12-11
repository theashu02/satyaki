import { Resolver, resolveSrv, resolveTxt } from "node:dns/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { FetchLike, Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import {
  assertSafeMcpHttpTarget,
  assertSafeStdioSpec,
} from "./catalog.js";
import { scrubMcpSecret } from "./crypto.js";
import type { McpConnectionRecord, McpSecretData } from "./store.js";

const STDERR_RING_LIMIT = 4096;
const SENSITIVE_ENV_NAME =
  /(?:key|secret|token|password|credential|private|openrouter|parallel|cloudflare|anthropic|openai)/i;

export interface OpenMcpClientResult {
  client: Client;
  transport: Transport;
  close: () => Promise<void>;
  getRecentStderr: () => string;
}

/**
 * Resolves a command binary name cleanly for Windows vs POSIX without a shell.
 */
function resolveSpawnCommand(command: string): string {
  if (process.platform === "win32" && (command === "npx" || command === "npm")) {
    return `${command}.cmd`;
  }
  return command;
}

/**
 * Merges safe default OS environment variables with scrubbed user-configured
 * connector variables, preventing parent API secrets from leaking to child processes.
 */
export function buildScrubbedStdioEnv(
  connectorEnv?: Record<string, string>,
): Record<string, string> {
  const base = getDefaultEnvironment();
  const safeBase: Record<string, string> = {};
  for (const [key, value] of Object.entries(base)) {
    if (!SENSITIVE_ENV_NAME.test(key)) {
      safeBase[key] = value;
    }
  }
  return {
    ...safeBase,
    ...(connectorEnv ?? {}),
  };
}

const FALLBACK_DNS_SERVERS = ["1.1.1.1", "8.8.8.8"];

/**
 * Expands a `mongodb+srv://` URI into a standard `mongodb://host1:port1,host2:port2/...`
 * seedlist URI when the OS DNS resolver refuses SRV queries (common on Windows when
 * Node.js c-ares sees `127.0.0.1` with no local DNS server on port 53).
 * Follows MongoDB Initial DNS Seedlist Discovery: sets `tls=true` by default and merges
 * TXT record options underneath explicit URI query params.
 */
export async function resolveMongoSrvConnectionString(
  rawUri: string,
  options?: {
    resolveSrvFn?: (hostname: string) => Promise<Array<{ name: string; port: number }>>;
    resolveTxtFn?: (hostname: string) => Promise<string[][]>;
  },
): Promise<string> {
  const trimmed = rawUri.trim();
  if (!trimmed.toLowerCase().startsWith("mongodb+srv://")) {
    return rawUri;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return rawUri;
  }

  const srvHost = parsed.hostname;
  if (!srvHost) {
    return rawUri;
  }

  const srvTarget = `_mongodb._tcp.${srvHost}`;
  let srvRecords: Array<{ name: string; port: number }>;
  let txtRecords: string[][] = [];

  if (options?.resolveSrvFn) {
    srvRecords = await options.resolveSrvFn(srvTarget);
    if (options.resolveTxtFn) {
      txtRecords = await options.resolveTxtFn(srvHost).catch(() => []);
    }
  } else {
    try {
      // Always expand mongodb+srv:// in the parent process because Bun's native DNS
      // succeeds on Windows even when the spawned Node.js child's c-ares hits 127.0.0.1:53.
      srvRecords = await resolveSrv(srvTarget);
      txtRecords = await resolveTxt(srvHost).catch(() => []);
    } catch {
      // OS DNS failed (e.g. ECONNREFUSED on 127.0.0.1:53); resolve via public DNS fallback.
      const fallbackResolver = new Resolver();
      fallbackResolver.setServers(FALLBACK_DNS_SERVERS);
      try {
        srvRecords = await fallbackResolver.resolveSrv(srvTarget);
      } catch {
        return rawUri;
      }
      txtRecords = await fallbackResolver.resolveTxt(srvHost).catch(() => []);
    }
  }

  if (!srvRecords || srvRecords.length === 0) {
    return rawUri;
  }

  const hostList = srvRecords
    .map((rec) => `${rec.name.replace(/\.$/, "")}:${rec.port || 27017}`)
    .join(",");

  const mergedParams = new URLSearchParams();
  mergedParams.set("tls", "true");

  // Merge TXT options first (per MongoDB SRV spec, explicit URI params override TXT options)
  for (const chunks of txtRecords) {
    const joined = chunks.join("").trim();
    if (!joined) continue;
    const txtParams = new URLSearchParams(joined);
    for (const [key, val] of txtParams.entries()) {
      mergedParams.set(key, val);
    }
  }

  for (const [key, val] of parsed.searchParams.entries()) {
    mergedParams.set(key, val);
  }

  const authPart = parsed.username
    ? parsed.password
      ? `${parsed.username}:${parsed.password}@`
      : `${parsed.username}@`
    : "";
  const dbPath = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "/";
  const queryString = mergedParams.toString();
  return `mongodb://${authPart}${hostList}${dbPath}${queryString ? `?${queryString}` : ""}`;
}

async function prepareStdioEnvWithSrvFallback(
  connectorEnv?: Record<string, string>,
): Promise<Record<string, string>> {
  const env = buildScrubbedStdioEnv(connectorEnv);
  const mongoUri = env.MDB_MCP_CONNECTION_STRING;
  if (mongoUri && mongoUri.trim().toLowerCase().startsWith("mongodb+srv://")) {
    env.MDB_MCP_CONNECTION_STRING = await resolveMongoSrvConnectionString(mongoUri);
  }
  return env;
}

/**
 * Resolves `${VAR}` placeholders in stdio args exclusively from connector-owned env vars.
 */
export function resolveStdioArgs(
  args: readonly string[],
  env: Record<string, string>,
): string[] {
  return args.map((arg) =>
    arg.replace(/\$\{([A-Z0-9_]+)\}/g, (_match, key: string) => {
      const value = env[key]?.trim();
      if (!value) {
        throw new Error(`Missing required environment variable '${key}'.`);
      }
      return value;
    }),
  );
}

/**
 * Composes an optional parent AbortSignal with a bounded timeout signal without
 * retaining dangling event listeners after completion.
 */
export function createTimeoutSignal(
  timeoutMs: number,
  parentSignal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort(new Error(`MCP operation timed out after ${timeoutMs}ms.`));
  }, timeoutMs);
  timer.unref?.();

  const onParentAbort = () => {
    controller.abort(
      parentSignal?.reason instanceof Error
        ? parentSignal.reason
        : new Error("Operation cancelled."),
    );
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timer);
      parentSignal?.removeEventListener("abort", onParentAbort);
    },
  };
}

export function buildHttpAuthHeaders(
  secrets: McpSecretData,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (secrets.headers) {
    for (const [key, value] of Object.entries(secrets.headers)) {
      const k = key.trim();
      if (k) headers[k] = value;
    }
  }
  if (secrets.bearerToken?.trim()) {
    headers["Authorization"] = `Bearer ${secrets.bearerToken.trim()}`;
  }
  return headers;
}

function appendBoundedStderr(current: string, chunk: unknown): string {
  const text =
    typeof chunk === "string"
      ? chunk
      : Buffer.isBuffer(chunk)
        ? chunk.toString("utf8")
        : String(chunk);
  const next = current + text;
  return next.length > STDERR_RING_LIMIT
    ? next.slice(next.length - STDERR_RING_LIMIT)
    : next;
}

function attachStderrBuffer(
  transport: StdioClientTransport,
): { getText: () => string; detach: () => void } {
  let stderrBuffer = "";
  const stream = transport.stderr;
  if (!stream) {
    return {
      getText: () => "",
      detach: () => {},
    };
  }
  const onData = (chunk: unknown) => {
    stderrBuffer = appendBoundedStderr(stderrBuffer, chunk);
  };
  stream.on("data", onData);
  return {
    getText: () => stderrBuffer,
    detach: () => {
      stream.off("data", onData);
    },
  };
}

function shouldFallbackToSse(error: unknown): boolean {
  if (error instanceof StreamableHTTPError) {
    return error.code === 404 || error.code === 405;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return msg.includes("405") || msg.includes("404") || msg.includes("method not allowed");
  }
  return false;
}

const CLIENT_INFO = {
  name: "satyaki-mcp-client",
  version: "0.1.0",
};

// Keep createRequire available only if needed for diagnostics; suppress unused warning cleanly.
void createRequire;

/**
 * Opens an initialized MCP Client + Transport pair for the given connector record.
 */
export async function openMcpClient(params: {
  record: McpConnectionRecord;
  secrets: McpSecretData;
  authProvider?: OAuthClientProvider;
  fetchFn?: FetchLike;
  connectTimeoutMs?: number;
  signal?: AbortSignal;
  onClose?: () => void;
}): Promise<OpenMcpClientResult> {
  const {
    record,
    secrets,
    authProvider,
    fetchFn,
    connectTimeoutMs = 20_000,
    signal,
    onClose,
  } = params;

  const secretStrings = [
    secrets.bearerToken,
    ...Object.values(secrets.headers ?? {}),
    ...Object.values(secrets.env ?? {}),
    secrets.oauthTokens?.access_token,
    secrets.oauthTokens?.refresh_token,
  ];

  const { signal: connectSignal, cleanup } = createTimeoutSignal(
    connectTimeoutMs,
    signal,
  );

  try {
    if (record.transport === "stdio") {
      if (!record.command) {
        throw new Error(`Connector '${record.name}' is missing a stdio command.`);
      }
      const rawArgs = record.args ?? [];
      const validated = assertSafeStdioSpec(record.command, rawArgs);
      const env = await prepareStdioEnvWithSrvFallback(secrets.env);
      const resolvedArgs = resolveStdioArgs(validated.args, env);
      const transport = new StdioClientTransport({
        command: resolveSpawnCommand(validated.command),
        args: resolvedArgs,
        env,
        cwd: tmpdir(),
        stderr: "pipe",
      });

      const stderrTracker = attachStderrBuffer(transport);
      const client = new Client(CLIENT_INFO, { capabilities: {} });

      let closed = false;
      const close = async () => {
        if (closed) return;
        closed = true;
        client.onclose = undefined;
        client.onerror = undefined;
        stderrTracker.detach();
        await client.close().catch(() => {});
        await transport.close().catch(() => {});
      };

      client.onclose = () => {
        if (!closed) {
          onClose?.();
        }
      };
      client.onerror = () => {
        // Surfaced through caller operations; avoid crashing unhandled error listeners
      };

      try {
        await client.connect(transport, { signal: connectSignal });
      } catch (error) {
        await close();
        const stderrTail = scrubMcpSecret(stderrTracker.getText().trim(), secretStrings);
        const rawMsg =
          error instanceof Error ? error.message : "Failed to connect stdio MCP server.";
        const enriched = stderrTail ? `${rawMsg} (${stderrTail})` : rawMsg;
        throw new Error(scrubMcpSecret(enriched, secretStrings), { cause: error });
      }

      return {
        client,
        transport,
        close,
        getRecentStderr: () => scrubMcpSecret(stderrTracker.getText(), secretStrings),
      };
    }

    if (!record.url) {
      throw new Error(`Connector '${record.name}' is missing an HTTP server URL.`);
    }

    const targetUrl = await assertSafeMcpHttpTarget(record.url);
    const headers = buildHttpAuthHeaders(secrets);

    const createStreamable = () => {
      const transport = new StreamableHTTPClientTransport(targetUrl, {
        requestInit: Object.keys(headers).length > 0 ? { headers } : undefined,
        authProvider,
        fetch: fetchFn,
        redirectPolicy: "same-origin",
      });
      return transport;
    };

    const connectWithTransport = async (
      transport: Transport,
    ): Promise<OpenMcpClientResult> => {
      const client = new Client(CLIENT_INFO, { capabilities: {} });
      let closed = false;
      const close = async () => {
        if (closed) return;
        closed = true;
        client.onclose = undefined;
        client.onerror = undefined;
        await client.close().catch(() => {});
        await transport.close().catch(() => {});
      };

      client.onclose = () => {
        if (!closed) {
          onClose?.();
        }
      };
      client.onerror = () => {};

      try {
        await client.connect(transport, { signal: connectSignal });
      } catch (error) {
        await close();
        throw error;
      }

      return {
        client,
        transport,
        close,
        getRecentStderr: () => "",
      };
    };

    const primaryTransport = createStreamable();
    try {
      return await connectWithTransport(primaryTransport);
    } catch (primaryError) {
      if (shouldFallbackToSse(primaryError) && !connectSignal.aborted) {
        const sseTransport = new SSEClientTransport(targetUrl, {
          requestInit: Object.keys(headers).length > 0 ? { headers } : undefined,
          authProvider,
          fetch: fetchFn,
          redirectPolicy: "same-origin",
        });
        try {
          return await connectWithTransport(sseTransport);
        } catch (sseError) {
          const msg =
            sseError instanceof Error ? sseError.message : "SSE MCP fallback failed.";
          throw new Error(scrubMcpSecret(msg, secretStrings), { cause: sseError });
        }
      }

      if (primaryError instanceof Error && primaryError.name === "UnauthorizedError") {
        throw primaryError;
      }

      const msg =
        primaryError instanceof Error
          ? primaryError.message
          : "Failed to connect HTTP MCP server.";
      throw new Error(scrubMcpSecret(msg, secretStrings), { cause: primaryError });
    }
  } finally {
    cleanup();
  }
}
