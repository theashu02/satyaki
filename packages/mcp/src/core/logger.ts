import { getRuntimeEnv } from "./config.js";
import { scrubMcpSecret } from "./redact.js";

function emitLog(
  level: "warn" | "error",
  message: string,
  secrets: readonly (string | undefined)[] = [],
): void {
  const env = getRuntimeEnv();
  if (level === "warn" && env.isTest) {
    return;
  }
  const safe = `[mcp] ${scrubMcpSecret(message, secrets)}`;
  if (level === "warn") {
    console.warn(safe);
  } else {
    console.error(safe);
  }
}

export const mcpLogger = {
  warn(message: string, secrets?: readonly (string | undefined)[]): void {
    emitLog("warn", message, secrets);
  },
  error(message: string, secrets?: readonly (string | undefined)[]): void {
    emitLog("error", message, secrets);
  },
};
