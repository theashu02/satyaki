import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { McpSecretData } from "./types.js";

export function createTimeoutSignal(
  timeoutMs: number,
  parentSignal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort(
      new Error(`MCP operation timed out after ${timeoutMs}ms.`),
    );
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

export function normalizeOAuthScopeString(
  raw?: string | readonly string[],
): string | undefined {
  if (!raw) return undefined;
  const parts: string[] =
    typeof raw === "string"
      ? raw.split(/[,\s]+/)
      : raw.flatMap((entry) => entry.split(/[,\s]+/));
  const cleaned = Array.from(
    new Set(parts.map((part) => part.trim()).filter(Boolean)),
  );
  return cleaned.length > 0 ? cleaned.join(" ") : undefined;
}

export function resolveFetchLike(baseFetch?: FetchLike): FetchLike {
  return baseFetch ?? ((input, init) => fetch(input, init));
}

/** Always releases timeout and parent-abort listeners after an SDK operation. */
export async function withTimeoutSignal<T>(
  timeoutMs: number,
  parentSignal: AbortSignal | undefined,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const { signal, cleanup } = createTimeoutSignal(timeoutMs, parentSignal);
  try {
    signal.throwIfAborted();
    return await operation(signal);
  } finally {
    cleanup();
  }
}
