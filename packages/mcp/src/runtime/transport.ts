import { tmpdir } from "node:os";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {
  FetchLike,
  Transport,
} from "@modelcontextprotocol/sdk/shared/transport.js";
import { collectSecretStrings, toScrubbedError } from "../core/errors.js";
import { buildHttpAuthHeaders, withTimeoutSignal } from "../core/http.js";
import { scrubMcpSecret } from "../core/redact.js";
import {
  assertSafeMcpHttpTarget,
  assertSafeStdioSpec,
} from "../core/security.js";
import type {
  McpConnectionRecord,
  McpSecretData,
  OpenMcpClientResult,
} from "../core/types.js";
import {
  getStdioEnvHooks,
  type RegisteredIntegrationsSnapshot,
} from "../registry.js";
import {
  attachStderrBuffer,
  buildScrubbedStdioEnv,
  resolveSpawnCommand,
  resolveStdioArgs,
} from "./stdio.js";

const CLIENT_INFO = { name: "satyaki-mcp-client", version: "0.1.0" };

function shouldFallbackToSse(error: unknown): boolean {
  if (error instanceof StreamableHTTPError) {
    return error.code === 404 || error.code === 405;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("405") ||
      msg.includes("404") ||
      msg.includes("method not allowed")
    );
  }
  return false;
}

async function connectClientTransport(params: {
  transport: Transport;
  connectSignal: AbortSignal;
  onClose?: () => void;
  cleanupBeforeClose?: () => void;
  getRecentStderr?: () => string;
}): Promise<OpenMcpClientResult> {
  const {
    transport,
    connectSignal,
    onClose,
    cleanupBeforeClose,
    getRecentStderr,
  } = params;
  const client = new Client(CLIENT_INFO, { capabilities: {} });

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    client.onclose = undefined;
    client.onerror = undefined;
    cleanupBeforeClose?.();
    await client.close().catch(() => {});
    await transport.close().catch(() => {});
  };

  client.onclose = () => {
    if (!closed) onClose?.();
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
    getRecentStderr: getRecentStderr ?? (() => ""),
  };
}

async function openStdioClient(params: {
  record: McpConnectionRecord;
  secrets: McpSecretData;
  secretStrings: Array<string | undefined>;
  connectSignal: AbortSignal;
  registry?: RegisteredIntegrationsSnapshot;
  onClose?: () => void;
}): Promise<OpenMcpClientResult> {
  const { record, secrets, secretStrings, connectSignal, registry, onClose } =
    params;
  if (!record.command) {
    throw new Error(`Connector '${record.name}' is missing a stdio command.`);
  }
  const validated = assertSafeStdioSpec(record.command, record.args ?? []);
  let env = buildScrubbedStdioEnv(secrets.env);
  for (const hook of getStdioEnvHooks(record.providerId, registry)) {
    env = await hook(env);
  }

  const transport = new StdioClientTransport({
    command: resolveSpawnCommand(validated.command),
    args: resolveStdioArgs(validated.args, env),
    env,
    cwd: tmpdir(),
    stderr: "pipe",
  });

  const stderrTracker = attachStderrBuffer(transport);
  try {
    return await connectClientTransport({
      transport,
      connectSignal,
      onClose,
      cleanupBeforeClose: () => stderrTracker.detach(),
      getRecentStderr: () =>
        scrubMcpSecret(stderrTracker.getText(), secretStrings),
    });
  } catch (error) {
    const stderrTail = scrubMcpSecret(
      stderrTracker.getText().trim(),
      secretStrings,
    );
    const rawMsg =
      error instanceof Error
        ? error.message
        : "Failed to connect stdio MCP server.";
    const enriched = stderrTail ? `${rawMsg} (${stderrTail})` : rawMsg;
    throw new Error(scrubMcpSecret(enriched, secretStrings), { cause: error });
  }
}

export async function openMcpClient(params: {
  record: McpConnectionRecord;
  secrets: McpSecretData;
  authProvider?: OAuthClientProvider;
  fetchFn?: FetchLike;
  connectTimeoutMs?: number;
  signal?: AbortSignal;
  registry?: RegisteredIntegrationsSnapshot;
  onClose?: () => void;
}): Promise<OpenMcpClientResult> {
  const {
    record,
    secrets,
    authProvider,
    fetchFn,
    connectTimeoutMs = 20_000,
    signal,
    registry,
    onClose,
  } = params;

  const secretStrings = collectSecretStrings(secrets);
  return withTimeoutSignal(connectTimeoutMs, signal, async (connectSignal) => {
    if (record.transport === "stdio") {
      return await openStdioClient({
        record,
        secrets,
        secretStrings,
        connectSignal,
        registry,
        onClose,
      });
    }

    if (!record.url) {
      throw new Error(
        `Connector '${record.name}' is missing an HTTP server URL.`,
      );
    }

    const targetUrl = await assertSafeMcpHttpTarget(record.url);
    const headers = buildHttpAuthHeaders(secrets);
    const httpTransportOptions = {
      requestInit: Object.keys(headers).length > 0 ? { headers } : undefined,
      authProvider,
      fetch: fetchFn,
      redirectPolicy: "same-origin" as const,
    };

    const connectHttp = (transport: Transport) =>
      connectClientTransport({ transport, connectSignal, onClose });

    try {
      return await connectHttp(
        new StreamableHTTPClientTransport(targetUrl, httpTransportOptions),
      );
    } catch (primaryError) {
      if (shouldFallbackToSse(primaryError) && !connectSignal.aborted) {
        try {
          return await connectHttp(
            new SSEClientTransport(targetUrl, httpTransportOptions),
          );
        } catch (sseError) {
          throw toScrubbedError(
            sseError,
            "SSE MCP fallback failed.",
            secretStrings,
          );
        }
      }

      if (
        primaryError instanceof Error &&
        primaryError.name === "UnauthorizedError"
      ) {
        throw primaryError;
      }
      throw toScrubbedError(
        primaryError,
        "Failed to connect HTTP MCP server.",
        secretStrings,
      );
    }
  });
}
