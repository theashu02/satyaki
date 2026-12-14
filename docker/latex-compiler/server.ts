import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export interface PdfCompileError {
  line: number | null;
  message: string;
  context: string;
}

export type PdfCompileResult =
  | {
      ok: true;
      pdfBase64: string;
      warnings: string[];
      pageCount?: number;
    }
  | {
      ok: false;
      errors: PdfCompileError[];
      rawLogTail: string;
    };

export interface ParsedLatexLog {
  errors: PdfCompileError[];
  warnings: string[];
  pageCount?: number;
  rawLogTail: string;
}

export interface CompileRequestBody {
  tex: string;
  assets?: Record<string, string>;
}

const DEFAULT_PORT = 4100;
const DEFAULT_JOBS_ROOT = "/tmp/jobs";
const COMPILE_TIMEOUT_MS = 25_000;
const MAX_REQUEST_BYTES = 10 * 1024 * 1024;
const MAX_TEX_BYTES = 1 * 1024 * 1024;
const MAX_ASSETS_COUNT = 32;
const MAX_SINGLE_ASSET_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_ASSETS_BYTES = 8 * 1024 * 1024;
const MAX_STDIO_BYTES = 512 * 1024;
const MAX_PARSED_ERRORS = 5;
const MAX_WARNINGS = 50;
const RAW_LOG_TAIL_CHARS = 4_000;
const MAX_CONCURRENT_JOBS = 2;
const MAX_QUEUED_JOBS = 16;

const ALLOWED_ASSET_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".pdf",
  ".eps",
  ".svg",
  ".webp",
  ".gif",
  ".csv",
  ".dat",
  ".txt",
]);

const RESERVED_ASSET_NAMES = new Set([
  "main.tex",
  "main.pdf",
  "main.log",
  "main.aux",
  "latexmkrc",
  ".latexmkrc",
]);

const SAFE_ASSET_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

interface DangerousRule {
  label: string;
  pattern: RegExp;
}

const DANGEROUS_TEX_RULES: readonly DangerousRule[] = [
  { label: "\\write18", pattern: /\\write\s*18(?![0-9])/ },
  { label: "\\openin", pattern: /\\openin(?![a-zA-Z])/ },
  { label: "\\openout", pattern: /\\openout(?![a-zA-Z])/ },
  { label: "\\directlua", pattern: /\\directlua(?![a-zA-Z])/ },
  { label: "\\latelua", pattern: /\\latelua(?![a-zA-Z])/ },
  { label: "\\luaescapestring", pattern: /\\luaescapestring(?![a-zA-Z])/ },
  {
    label: "\\input{/...",
    pattern: /\\input(?![a-zA-Z])\s*(?:\{\s*(?:\/|\\|~|\.\.)|["']?\s*(?:\/|\\|~|\.\.))/,
  },
  {
    label: "\\include{/...",
    pattern: /\\include(?![a-zA-Z])\s*(?:\{\s*(?:\/|\\|~|\.\.)|["']?\s*(?:\/|\\|~|\.\.))/,
  },
  {
    label: "\\input{.../../...}",
    pattern: /\\(?:input|include|verbatiminput|lstinputlisting|includegraphics)(?![a-zA-Z])\s*(?:\[[^\]]*\]\s*)?\{[^}]*(?:^|[\\/])\.\.(?:[\\/]|$)/,
  },
  {
    label: "\\includegraphics{/...",
    pattern: /\\(?:verbatiminput|lstinputlisting|includegraphics)(?![a-zA-Z])\s*(?:\[[^\]]*\]\s*)?\{\s*(?:\/|\\|~|\.\.)/,
  },
  {
    label: "\\@@input",
    pattern: /\\@@input(?![a-zA-Z])/,
  },
];

export function extractTexContext(
  texSource: string,
  lineNumber: number | null,
  radius = 3,
): string {
  if (lineNumber === null || !Number.isInteger(lineNumber) || lineNumber < 1) {
    return "";
  }
  const lines = texSource.replace(/\r\n/g, "\n").split("\n");
  if (lineNumber > lines.length) {
    return "";
  }
  const start = Math.max(1, lineNumber - radius);
  const end = Math.min(lines.length, lineNumber + radius);
  const out: string[] = [];
  for (let ln = start; ln <= end; ln++) {
    const prefix = ln === lineNumber ? "> " : "  ";
    out.push(`${prefix}${ln}: ${lines[ln - 1] ?? ""}`);
  }
  return out.join("\n");
}

export function validateTexSource(tex: string): PdfCompileError | null {
  if (tex.includes("\u0000")) {
    return {
      line: null,
      message: "LaTeX source must not contain null bytes.",
      context: "",
    };
  }

  const normalized = tex.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  for (const rule of DANGEROUS_TEX_RULES) {
    const match = rule.pattern.exec(normalized);
    if (match) {
      const upToMatch = normalized.slice(0, match.index);
      const lineNumber = upToMatch.split("\n").length;
      return {
        line: lineNumber,
        message: `Disallowed LaTeX primitive or path reference detected (${rule.label}).`,
        context: extractTexContext(normalized, lineNumber),
      };
    }
  }

  // Also check single-line raw path attempts in case of tricky spacing across comments
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/\\(?:input|include)(?![a-zA-Z])\s*\{[^}]*\.\.[^}]*\}/.test(line)) {
      return {
        line: i + 1,
        message: "Disallowed relative parent path in \\input or \\include.",
        context: extractTexContext(normalized, i + 1),
      };
    }
  }

  return null;
}

export function sanitizeAssetFilename(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed || trimmed.includes("/") || trimmed.includes("\\")) {
    throw new Error(`Invalid asset filename "${rawName}".`);
  }
  if (
    trimmed.startsWith(".") ||
    trimmed.includes("..") ||
    trimmed.includes("\u0000") ||
    !SAFE_ASSET_NAME_RE.test(trimmed)
  ) {
    throw new Error(`Unsafe asset filename "${rawName}".`);
  }
  if (RESERVED_ASSET_NAMES.has(trimmed.toLowerCase())) {
    throw new Error(`Reserved asset filename "${rawName}" is not allowed.`);
  }
  const ext = path.extname(trimmed).toLowerCase();
  if (!ALLOWED_ASSET_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported asset file extension "${ext || "(none)"}" for "${rawName}".`,
    );
  }
  return trimmed;
}

export function decodeAssetBase64(name: string, rawBase64: string): Uint8Array {
  if (typeof rawBase64 !== "string") {
    throw new Error(`Asset "${name}" payload must be a base64 string.`);
  }
  const stripped = rawBase64
    .replace(/^data:[^;,]+;base64,/i, "")
    .replace(/\s+/g, "");
  if (
    !stripped ||
    stripped.length % 4 !== 0 ||
    !BASE64_RE.test(stripped)
  ) {
    throw new Error(`Asset "${name}" contains invalid base64 data.`);
  }
  const buf = Buffer.from(stripped, "base64");
  if (buf.byteLength === 0) {
    throw new Error(`Asset "${name}" decoded to an empty buffer.`);
  }
  if (buf.byteLength > MAX_SINGLE_ASSET_BYTES) {
    throw new Error(
      `Asset "${name}" exceeds maximum size (${MAX_SINGLE_ASSET_BYTES} bytes).`,
    );
  }
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

/**
 * Parses a LuaLaTeX / pdfTeX log file for up to 5 structured errors
 * (`! ...`, `l.<num>`, plus ±3 lines of `.tex` context) and `Overfull \hbox` warnings.
 */
export function parseLatexLog(log: string, texSource: string): ParsedLatexLog {
  const normalizedLog = log.replace(/\r\n/g, "\n");
  const normalizedTex = texSource.replace(/\r\n/g, "\n");
  const logLines = normalizedLog.split("\n");

  const extractedErrors: PdfCompileError[] = [];
  const fallbackFatalErrors: PdfCompileError[] = [];
  const seenErrorKeys = new Set<string>();

  for (let i = 0; i < logLines.length; i++) {
    const line = logLines[i] ?? "";
    if (!line.startsWith("! ")) {
      continue;
    }

    const messageParts: string[] = [line.slice(2).trim()];
    for (let k = i + 1; k < Math.min(logLines.length, i + 4); k++) {
      const next = logLines[k] ?? "";
      if (
        !next.trim() ||
        next.startsWith("! ") ||
        /^l\.\d+\b/.test(next) ||
        next.startsWith("<") ||
        next.startsWith("See the LaTeX") ||
        next.startsWith("Type  H ") ||
        next.startsWith(" ...")
      ) {
        break;
      }
      // TeX wraps long error lines around column 79
      if ((logLines[k - 1] ?? "").length >= 76) {
        messageParts.push(next.trim());
      } else {
        break;
      }
    }

    const message = messageParts.join(" ").replace(/\s+/g, " ").trim();
    const isGenericStop =
      message.startsWith("==> Fatal error occurred") ||
      message === "Emergency stop.";

    let errorLine: number | null = null;
    for (let j = i + 1; j < Math.min(logLines.length, i + 25); j++) {
      const candidate = logLines[j] ?? "";
      if (candidate.startsWith("! ")) {
        break;
      }
      const lineMatch = /^l\.(\d+)\b/.exec(candidate);
      if (lineMatch) {
        errorLine = Number(lineMatch[1]);
        break;
      }
    }

    const dedupeKey = `${errorLine ?? "null"}:${message}`;
    if (seenErrorKeys.has(dedupeKey)) {
      continue;
    }
    seenErrorKeys.add(dedupeKey);

    const structuredError: PdfCompileError = {
      line: errorLine,
      message,
      context: extractTexContext(normalizedTex, errorLine, 3),
    };

    if (isGenericStop) {
      fallbackFatalErrors.push(structuredError);
    } else {
      extractedErrors.push(structuredError);
      if (extractedErrors.length >= MAX_PARSED_ERRORS) {
        break;
      }
    }
  }

  const errors =
    extractedErrors.length > 0
      ? extractedErrors.slice(0, MAX_PARSED_ERRORS)
      : fallbackFatalErrors.slice(0, MAX_PARSED_ERRORS);

  const warnings: string[] = [];
  const seenWarnings = new Set<string>();
  for (let i = 0; i < logLines.length; i++) {
    const line = logLines[i] ?? "";
    if (!line.includes("Overfull \\hbox")) {
      continue;
    }
    let warning = line.trim();
    const next = logLines[i + 1] ?? "";
    if (
      next.trim() &&
      !next.startsWith("Overfull ") &&
      !next.startsWith("Underfull ") &&
      !next.startsWith("! ") &&
      (warning.length >= 75 || /in paragraph|at line|while \\output/.test(next))
    ) {
      warning = `${warning} ${next.trim()}`;
    }
    if (!seenWarnings.has(warning)) {
      seenWarnings.add(warning);
      warnings.push(warning);
      if (warnings.length >= MAX_WARNINGS) {
        break;
      }
    }
  }

  let pageCount: number | undefined;
  const outputWrittenIdx = normalizedLog.lastIndexOf("Output written on ");
  if (outputWrittenIdx !== -1) {
    const outputTail = normalizedLog
      .slice(outputWrittenIdx, outputWrittenIdx + 300)
      .replace(/\n/g, "");
    const pageMatch = /\((\d+)\s*pages?,\s*\d+\s*bytes\)/i.exec(outputTail);
    if (pageMatch) {
      const parsed = Number(pageMatch[1]);
      if (Number.isInteger(parsed) && parsed > 0) {
        pageCount = parsed;
      }
    }
  }

  const rawLogTail =
    normalizedLog.length > RAW_LOG_TAIL_CHARS
      ? normalizedLog.slice(-RAW_LOG_TAIL_CHARS).trimStart()
      : normalizedLog.trim();

  return {
    errors,
    warnings,
    ...(pageCount !== undefined ? { pageCount } : {}),
    rawLogTail,
  };
}

class BoundedSemaphore {
  private active = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(
    private readonly maxConcurrent: number,
    private readonly maxQueued: number,
  ) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      if (this.waiters.length >= this.maxQueued) {
        throw new QueueFullError(
          "LaTeX compiler queue is full. Please retry shortly.",
        );
      }
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
      });
    }

    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      const next = this.waiters.shift();
      if (next) {
        next();
      }
    }
  }
}

class QueueFullError extends Error {}

async function readBoundedStream(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<string> {
  if (!stream) return "";
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (total < maxBytes) {
        const remaining = maxBytes - total;
        const slice =
          value.byteLength <= remaining ? value : value.subarray(0, remaining);
        chunks.push(slice);
        total += slice.byteLength;
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}

function buildSanitizedChildEnv(jobDir: string): Record<string, string> {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    HOME: jobDir,
    TMPDIR: jobDir,
    TEMP: jobDir,
    TMP: jobDir,
    XDG_CACHE_HOME: jobDir,
    LC_ALL: "C.UTF-8",
    LANG: "C.UTF-8",
  };
  for (const key of [
    "TEXMFDIST",
    "TEXMFLOCAL",
    "TEXMFVAR",
    "TEXMFCONFIG",
    "TEXMFCNF",
    "FONTCONFIG_PATH",
    "FONTCONFIG_FILE",
  ]) {
    const val = process.env[key];
    if (val) {
      env[key] = val;
    }
  }
  return env;
}

function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export async function compileLatexDocument(
  input: {
    tex: string;
    assets: Map<string, Uint8Array>;
  },
  options?: {
    jobsRoot?: string;
    timeoutMs?: number;
  },
): Promise<PdfCompileResult> {
  const jobsRoot = options?.jobsRoot ?? process.env.LATEX_JOBS_DIR ?? DEFAULT_JOBS_ROOT;
  const timeoutMs = options?.timeoutMs ?? COMPILE_TIMEOUT_MS;
  const jobDir = path.join(jobsRoot, randomUUID());
  const mainTexPath = path.join(jobDir, "main.tex");
  const mainLogPath = path.join(jobDir, "main.log");
  const mainPdfPath = path.join(jobDir, "main.pdf");

  await mkdir(jobDir, { recursive: true, mode: 0o700 });

  try {
    await writeFile(mainTexPath, input.tex, "utf8");
    for (const [assetName, assetBytes] of input.assets.entries()) {
      const targetPath = path.resolve(jobDir, assetName);
      if (targetPath !== path.join(jobDir, assetName)) {
        throw new Error(`Invalid asset path resolution for "${assetName}".`);
      }
      await writeFile(targetPath, assetBytes);
    }

    const proc = Bun.spawn(
      [
        "latexmk",
        "-lualatex",
        "-interaction=nonstopmode",
        "-halt-on-error",
        "-no-shell-escape",
        `-outdir=${jobDir}`,
        mainTexPath,
      ],
      {
        cwd: jobDir,
        env: buildSanitizedChildEnv(jobDir),
        stdout: "pipe",
        stderr: "pipe",
      },
    );

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        proc.kill("SIGKILL");
      } catch {
        // Ignore if process already exited
      }
    }, timeoutMs);

    const [stdoutText, stderrText, exitCode] = await Promise.all([
      readBoundedStream(proc.stdout, MAX_STDIO_BYTES),
      readBoundedStream(proc.stderr, MAX_STDIO_BYTES),
      proc.exited,
    ]).finally(() => {
      clearTimeout(timer);
    });

    let logText = "";
    try {
      logText = await readFile(mainLogPath, "utf8");
    } catch {
      logText = "";
    }

    const parsed = parseLatexLog(logText, input.tex);
    const fallbackTail = `${stdoutText}\n${stderrText}`
      .trim()
      .slice(-RAW_LOG_TAIL_CHARS);
    const rawLogTail = parsed.rawLogTail || fallbackTail;

    if (timedOut) {
      const timeoutError: PdfCompileError = {
        line: null,
        message: `LaTeX compilation timed out after ${Math.round(timeoutMs / 1000)}s.`,
        context: "",
      };
      return {
        ok: false,
        errors: [timeoutError, ...parsed.errors].slice(0, MAX_PARSED_ERRORS),
        rawLogTail:
          rawLogTail || "Compilation exceeded maximum execution time limit.",
      };
    }

    if (exitCode === 0) {
      try {
        const pdfBuffer = await readFile(mainPdfPath);
        const pdfBytes = new Uint8Array(
          pdfBuffer.buffer,
          pdfBuffer.byteOffset,
          pdfBuffer.byteLength,
        );
        if (hasPdfMagicHeader(pdfBytes)) {
          return {
            ok: true,
            pdfBase64: pdfBuffer.toString("base64"),
            warnings: parsed.warnings,
            ...(parsed.pageCount !== undefined
              ? { pageCount: parsed.pageCount }
              : {}),
          };
        }
      } catch {
        // Fall through to error result if main.pdf is missing or unreadable
      }
    }

    const errors =
      parsed.errors.length > 0
        ? parsed.errors
        : [
            {
              line: null,
              message: `LaTeX compilation failed with exit code ${exitCode}.`,
              context: "",
            },
          ];

    return {
      ok: false,
      errors,
      rawLogTail: rawLogTail || `latexmk exited with code ${exitCode}.`,
    };
  } finally {
    await rm(jobDir, { recursive: true, force: true }).catch(() => {});
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function compileErrorResponse(
  message: string,
  status: number,
  extra?: Partial<PdfCompileError>,
): Response {
  const result: PdfCompileResult = {
    ok: false,
    errors: [
      {
        line: extra?.line ?? null,
        message,
        context: extra?.context ?? "",
      },
    ],
    rawLogTail: message,
  };
  return jsonResponse(result, status);
}

export function createLatexCompilerFetchHandler(options?: {
  jobsRoot?: string;
  timeoutMs?: number;
  compileFn?: typeof compileLatexDocument;
}) {
  const semaphore = new BoundedSemaphore(MAX_CONCURRENT_JOBS, MAX_QUEUED_JOBS);
  const compileImpl = options?.compileFn ?? compileLatexDocument;

  return async function handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse({ ok: true, engine: "lualatex" }, 200);
    }

    if (request.method === "POST" && url.pathname === "/compile") {
      const contentLength = Number(request.headers.get("content-length") ?? "0");
      if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
        return compileErrorResponse(
          `Request body exceeds maximum size (${MAX_REQUEST_BYTES} bytes).`,
          413,
        );
      }

      let rawBytes: Uint8Array;
      try {
        rawBytes = new Uint8Array(await request.arrayBuffer());
      } catch {
        return compileErrorResponse("Failed to read request body.", 400);
      }

      if (rawBytes.byteLength > MAX_REQUEST_BYTES) {
        return compileErrorResponse(
          `Request body exceeds maximum size (${MAX_REQUEST_BYTES} bytes).`,
          413,
        );
      }

      let payload: unknown;
      try {
        payload = JSON.parse(new TextDecoder().decode(rawBytes));
      } catch {
        return compileErrorResponse("Request body must be valid JSON.", 400);
      }

      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return compileErrorResponse(
          "Request body must be a JSON object with a 'tex' string.",
          400,
        );
      }

      const body = payload as Record<string, unknown>;
      if (typeof body.tex !== "string" || !body.tex.trim()) {
        return compileErrorResponse(
          "Field 'tex' must be a non-empty LaTeX source string.",
          400,
        );
      }

      if (Buffer.byteLength(body.tex, "utf8") > MAX_TEX_BYTES) {
        return compileErrorResponse(
          `LaTeX source exceeds maximum size (${MAX_TEX_BYTES} bytes).`,
          413,
        );
      }

      const securityError = validateTexSource(body.tex);
      if (securityError) {
        const result: PdfCompileResult = {
          ok: false,
          errors: [securityError],
          rawLogTail: "Rejected by security policy before compilation.",
        };
        return jsonResponse(result, 400);
      }

      const decodedAssets = new Map<string, Uint8Array>();
      if (body.assets !== undefined) {
        if (
          !body.assets ||
          typeof body.assets !== "object" ||
          Array.isArray(body.assets)
        ) {
          return compileErrorResponse(
            "Field 'assets' must be a map of filename to base64 string.",
            400,
          );
        }

        const entries = Object.entries(body.assets as Record<string, unknown>);
        if (entries.length > MAX_ASSETS_COUNT) {
          return compileErrorResponse(
            `Too many assets (${entries.length}); maximum is ${MAX_ASSETS_COUNT}.`,
            400,
          );
        }

        let totalAssetBytes = 0;
        try {
          for (const [rawName, rawValue] of entries) {
            const safeName = sanitizeAssetFilename(rawName);
            if (typeof rawValue !== "string") {
              throw new Error(
                `Asset "${safeName}" payload must be a base64 string.`,
              );
            }
            const bytes = decodeAssetBase64(safeName, rawValue);
            totalAssetBytes += bytes.byteLength;
            if (totalAssetBytes > MAX_TOTAL_ASSETS_BYTES) {
              return compileErrorResponse(
                `Total decoded assets exceed maximum size (${MAX_TOTAL_ASSETS_BYTES} bytes).`,
                413,
              );
            }
            decodedAssets.set(safeName, bytes);
          }
        } catch (error) {
          return compileErrorResponse(
            error instanceof Error ? error.message : "Invalid asset payload.",
            400,
          );
        }
      }

      try {
        const result = await semaphore.run(() =>
          compileImpl(
            { tex: body.tex as string, assets: decodedAssets },
            {
              jobsRoot: options?.jobsRoot,
              timeoutMs: options?.timeoutMs,
            },
          ),
        );
        return jsonResponse(result, 200);
      } catch (error) {
        if (error instanceof QueueFullError) {
          return compileErrorResponse(error.message, 503);
        }
        return compileErrorResponse(
          error instanceof Error
            ? error.message
            : "Internal LaTeX compiler error.",
          500,
        );
      }
    }

    return jsonResponse({ error: "Not found" }, 404);
  };
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? String(DEFAULT_PORT));
  const jobsRoot = process.env.LATEX_JOBS_DIR ?? DEFAULT_JOBS_ROOT;
  await mkdir(jobsRoot, { recursive: true, mode: 0o700 });

  const server = Bun.serve({
    port: Number.isInteger(port) && port > 0 ? port : DEFAULT_PORT,
    hostname: "0.0.0.0",
    fetch: createLatexCompilerFetchHandler({ jobsRoot }),
  });

  console.info(
    `LaTeX compiler listening on http://${server.hostname}:${server.port}`,
  );
}
