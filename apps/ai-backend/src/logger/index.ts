import { ConsoleLogger, LogLevel } from "@mastra/core/logger";
import { Elysia } from "elysia";
import { env } from "../config/env";

const SECRET_KEY = /api[-_]?key|token|secret|password|authorization/i;
const startTimes = new WeakMap<Request, number>();

const C = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  gray: "\x1b[90m",
} as const;

const LEVEL_RANK: Record<string, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 99,
};

const nowTime = () => new Date().toTimeString().slice(0, 8);

const formatDuration = (ms: number) =>
  ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms < 1 ? ms.toFixed(1) : Math.round(ms)}ms`;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined || typeof value !== "object") return value;
  if (depth >= 3) return "[MaxDepth]";
  if (value instanceof Error) return value.message;
  if (Array.isArray(value)) return value.slice(0, 10).map((item) => sanitize(item, depth + 1));

  return Object.fromEntries(
    Object.entries(value).map(([key, val]) => [
      key,
      SECRET_KEY.test(key) ? "[REDACTED]" : sanitize(val, depth + 1),
    ]),
  );
}

function formatValue(value: unknown): string {
  if (typeof value === "string") {
    return /\s/.test(value) ? `"${value}"` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function formatMeta(meta?: Record<string, unknown>): string {
  if (!meta) return "";
  const clean = sanitize(meta) as Record<string, unknown>;
  const pairs = Object.entries(clean)
    .filter(([, val]) => val !== undefined)
    .map(([key, val]) => `${C.dim}${key}=${C.reset}${formatValue(val)}`);
  return pairs.length ? `  ${pairs.join("  ")}` : "";
}

function splitName(name: string): { scope: string; action: string } {
  const parts = name.split(".");
  if (parts.length === 1) return { scope: "app", action: name };
  const action = parts.pop()!;
  const scope = parts[parts.length - 1]!;
  return { scope, action };
}

function formatLine(
  badge: string,
  color: string,
  scope: string,
  text: string,
  meta?: Record<string, unknown>,
): string {
  const time = `${C.dim}${nowTime()}${C.reset}`;
  const lvl = `${color}${badge.padEnd(5)}${C.reset}`;
  const tag = `${C.cyan}[${scope}]${C.reset}${" ".repeat(Math.max(1, 8 - scope.length))}`;
  return `${time} ${lvl} ${tag}${text}${formatMeta(meta)}`;
}

class AppLogger extends ConsoleLogger {
  private readonly minRank: number;

  constructor(level: LogLevel) {
    super({ name: "ai-backend", level });
    this.minRank = LEVEL_RANK[level] ?? LEVEL_RANK.info;
  }

  private enabled(level: "debug" | "info" | "warn" | "error") {
    return LEVEL_RANK[level] >= this.minRank;
  }

  private write(
    level: "debug" | "info" | "warn" | "error",
    badge: string,
    color: string,
    scope: string,
    text: string,
    meta?: Record<string, unknown>,
  ) {
    if (!this.enabled(level)) return;
    const line = formatLine(badge, color, scope, text, meta);
    if (level === "error") super.error(line);
    else if (level === "warn") super.warn(line);
    else if (level === "debug") super.debug(line);
    else super.info(line);
  }

  override debug(message: string, args?: Record<string, unknown>) {
    this.write("debug", "DEBUG", C.gray, "app", message, args);
  }

  override info(message: string, args?: Record<string, unknown>) {
    this.write("info", "INFO", C.cyan, "app", message, args);
  }

  override warn(message: string, args?: Record<string, unknown>) {
    this.write("warn", "WARN", C.yellow, "app", message, args);
  }

  override error(message: string, args?: Record<string, unknown>) {
    this.write("error", "ERR", C.red, "app", message, args);
  }

  scoped(scope: string) {
    return {
      debug: (text: string, meta?: Record<string, unknown>) =>
        this.write("debug", "DEBUG", C.gray, scope, text, meta),
      info: (text: string, meta?: Record<string, unknown>) =>
        this.write("info", "INFO", C.cyan, scope, text, meta),
      ok: (text: string, meta?: Record<string, unknown>) =>
        this.write("info", "OK", C.green, scope, text, meta),
      warn: (text: string, meta?: Record<string, unknown>) =>
        this.write("warn", "WARN", C.yellow, scope, text, meta),
      error: (text: string, meta?: Record<string, unknown>) =>
        this.write("error", "ERR", C.red, scope, text, meta),
    };
  }
}

export const logger = new AppLogger(env.LOG_LEVEL as LogLevel);

export type TraceOptions = {
  level?: "info" | "debug";
};

export function traceCall<T>(
  name: string,
  fn: () => T,
  meta?: Record<string, unknown>,
  options: TraceOptions = {},
): T {
  const { scope, action } = splitName(name);
  const log = logger.scoped(scope);
  const level = options.level ?? "info";
  const start = performance.now();

  log.debug(`→ ${action}`, meta);

  const onOk = <R>(result: R): R => {
    const duration = formatDuration(performance.now() - start);
    if (level === "debug") log.debug(`✓ ${action} (${duration})`, meta);
    else log.ok(`${action} ${C.dim}(${duration})${C.reset}`, meta);
    return result;
  };

  const onFail = (error: unknown): never => {
    const duration = formatDuration(performance.now() - start);
    log.error(`${action} failed ${C.dim}(${duration})${C.reset}`, {
      ...meta,
      error: errorMessage(error),
    });
    throw error;
  };

  let result: T;
  try {
    result = fn();
  } catch (error) {
    return onFail(error);
  }

  return typeof (result as { then?: unknown })?.then === "function"
    ? (Promise.resolve(result).then(onOk, onFail) as T)
    : onOk(result);
}

export function withLogging<T extends (...args: never[]) => unknown>(
  name: string,
  fn: T,
  getMeta?: (...args: Parameters<T>) => Record<string, unknown>,
  options?: TraceOptions,
): T {
  return ((...args: Parameters<T>) =>
    traceCall(
      name,
      () => fn(...args),
      getMeta ? getMeta(...args) : args.length ? { args } : undefined,
      options,
    )) as T;
}

const httpLog = logger.scoped("http");

export const requestLogger = new Elysia({ name: "request-logger" })
  .onRequest(({ request }) => {
    startTimes.set(request, performance.now());
  })
  .onAfterResponse({ as: "global" }, ({ request, set, responseValue }) => {
    const start = startTimes.get(request);
    const duration = formatDuration(start ? performance.now() - start : 0);
    const status =
      responseValue instanceof Response ? responseValue.status : Number(set.status ?? 200);
    const path = new URL(request.url).pathname;
    const text = `${request.method} ${path} ${C.dim}(${duration})${C.reset}`;

    if (status >= 500) httpLog.error(text, { status });
    else if (status >= 400) httpLog.warn(text, { status });
    else httpLog.ok(text, { status });
  })
  .onError({ as: "global" }, ({ request, error, code }) => {
    const start = startTimes.get(request);
    const duration = formatDuration(start ? performance.now() - start : 0);
    const path = new URL(request.url).pathname;

    httpLog.error(`${request.method} ${path} ${C.dim}(${duration})${C.reset}`, {
      code,
      error: errorMessage(error),
    });
  });
