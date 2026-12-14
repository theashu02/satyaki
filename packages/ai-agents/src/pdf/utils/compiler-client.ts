import {
  PdfCompileResultSchema,
  type PdfCompileResult,
} from "@satyaki/types";
import type {
  CompilerClient,
  CompilerCompileRequest,
  CompilerHealthResult,
} from "../../core/types.js";

const DEFAULT_COMPILER_URL = "http://localhost:4100";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 250;
const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 502, 503, 504]);

export class LatexCompilerHttpError extends Error {
  readonly status: number | null;
  readonly retryable: boolean;

  constructor(
    message: string,
    status: number | null,
    retryable: boolean,
  ) {
    super(message);
    this.name = "LatexCompilerHttpError";
    this.status = status;
    this.retryable = retryable;
  }
}

export type CompilerFetchFn = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface HttpLatexCompilerClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  fetchFn?: CompilerFetchFn;
  sleepFn?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

async function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : new DOMException("Aborted", "AbortError");
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException("Aborted", "AbortError"),
      );
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isAbortLikeError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function isRetryableNetworkFailure(
  error: unknown,
  callerSignal?: AbortSignal,
): boolean {
  if (callerSignal?.aborted) {
    return false;
  }
  if (error instanceof LatexCompilerHttpError) {
    return error.retryable;
  }
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return true;
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return false;
  }
  // `fetch()` rejects with TypeError (or network/socket error) on DNS, ECONNREFUSED, ECONNRESET, etc.
  return error instanceof TypeError || error instanceof Error;
}

export class HttpLatexCompilerClient implements CompilerClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly fetchFn: CompilerFetchFn;
  private readonly sleepFn: (ms: number, signal?: AbortSignal) => Promise<void>;

  constructor(options?: HttpLatexCompilerClientOptions) {
    const configured =
      options?.baseUrl ??
      process.env.LATEX_COMPILER_URL?.trim() ??
      DEFAULT_COMPILER_URL;
    this.baseUrl = configured.replace(/\/+$/, "");
    this.timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = Math.max(0, options?.maxRetries ?? DEFAULT_MAX_RETRIES);
    this.baseDelayMs = Math.max(0, options?.baseDelayMs ?? DEFAULT_BASE_DELAY_MS);
    this.fetchFn =
      options?.fetchFn ?? ((input, init) => fetch(input, init));
    this.sleepFn = options?.sleepFn ?? defaultSleep;
  }

  async health(): Promise<CompilerHealthResult> {
    const signal = AbortSignal.timeout(Math.min(this.timeoutMs, 5_000));
    const res = await this.fetchFn(`${this.baseUrl}/health`, {
      method: "GET",
      signal,
    });
    if (!res.ok) {
      throw new LatexCompilerHttpError(
        `LaTeX compiler health check failed with HTTP ${res.status}.`,
        res.status,
        RETRYABLE_HTTP_STATUSES.has(res.status),
      );
    }
    return (await res.json()) as CompilerHealthResult;
  }

  async compile(request: CompilerCompileRequest): Promise<PdfCompileResult> {
    const timeoutMs = request.timeoutMs ?? this.timeoutMs;
    const bodyJson = JSON.stringify({
      tex: request.tex,
      ...(request.assets !== undefined ? { assets: request.assets } : {}),
    });

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (request.signal?.aborted) {
        throw request.signal.reason instanceof Error
          ? request.signal.reason
          : new DOMException("Compilation request aborted.", "AbortError");
      }

      const timeoutSignal = AbortSignal.timeout(timeoutMs);
      const combinedSignal = request.signal
        ? AbortSignal.any([request.signal, timeoutSignal])
        : timeoutSignal;

      try {
        const res = await this.fetchFn(`${this.baseUrl}/compile`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: bodyJson,
          signal: combinedSignal,
        });

        const rawText = await res.text();
        let parsedJson: unknown;
        try {
          parsedJson = rawText ? JSON.parse(rawText) : null;
        } catch {
          parsedJson = null;
        }

        // Compile diagnostics (`ok: false`) or rejected 400 validation errors that carry
        // structured `PdfCompileResult` payloads must never be retried.
        const compileResult = PdfCompileResultSchema.safeParse(parsedJson);
        if (compileResult.success) {
          if (res.ok || res.status === 400 || res.status === 413 || res.status === 422) {
            return compileResult.data;
          }
        }

        const retryable = RETRYABLE_HTTP_STATUSES.has(res.status);
        throw new LatexCompilerHttpError(
          `LaTeX compiler returned HTTP ${res.status}.`,
          res.status,
          retryable,
        );
      } catch (error) {
        lastError = error;

        if (
          attempt >= this.maxRetries ||
          !isRetryableNetworkFailure(error, request.signal)
        ) {
          if (error instanceof LatexCompilerHttpError) {
            throw error;
          }
          if (isAbortLikeError(error) && request.signal?.aborted) {
            throw error;
          }
          const message =
            error instanceof Error ? error.message : String(error);
          throw new LatexCompilerHttpError(
            `Failed to reach LaTeX compiler at ${this.baseUrl}: ${message}`,
            null,
            true,
          );
        }

        const backoffMs = this.baseDelayMs * Math.pow(2, attempt);
        if (backoffMs > 0) {
          await this.sleepFn(backoffMs, request.signal);
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new LatexCompilerHttpError(
          "LaTeX compilation failed after retries.",
          null,
          true,
        );
  }
}

export function createLatexCompilerClientFromEnv(
  options?: HttpLatexCompilerClientOptions,
): HttpLatexCompilerClient {
  return new HttpLatexCompilerClient(options);
}
