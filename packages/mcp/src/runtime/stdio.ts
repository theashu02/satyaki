import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";

const STDERR_RING_LIMIT = 4096;
const SENSITIVE_ENV_NAME =
  /(?:key|secret|token|password|credential|private|openrouter|parallel|cloudflare|anthropic|openai)/i;

export function resolveSpawnCommand(command: string): string {
  if (process.platform === "win32" && (command === "npx" || command === "npm")) {
    return `${command}.cmd`;
  }
  return command;
}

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
  return { ...safeBase, ...(connectorEnv ?? {}) };
}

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

export function attachStderrBuffer(
  transport: StdioClientTransport,
): { getText: () => string; detach: () => void } {
  let stderrBuffer = "";
  const stream = transport.stderr;
  if (!stream) {
    return { getText: () => "", detach: () => {} };
  }
  const onData = (chunk: unknown) => {
    const text =
      typeof chunk === "string"
        ? chunk
        : Buffer.isBuffer(chunk)
          ? chunk.toString("utf8")
          : String(chunk);
    const next = stderrBuffer + text;
    stderrBuffer =
      next.length > STDERR_RING_LIMIT
        ? next.slice(next.length - STDERR_RING_LIMIT)
        : next;
  };
  stream.on("data", onData);
  return {
    getText: () => stderrBuffer,
    detach: () => stream.off("data", onData),
  };
}
