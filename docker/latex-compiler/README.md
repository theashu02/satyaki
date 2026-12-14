# Isolated LaTeX-to-PDF Compiler Microservice

Hardened, stateless `lualatex` + `latexmk` compilation microservice running as a non-root user (`latex`) with a read-only root filesystem and per-request temp jobs under `/tmp/jobs/<uuid>`.

## Endpoints

- `GET /health` -> `{ "ok": true, "engine": "lualatex" }`
- `POST /compile` -> accepts `{ "tex": string, "assets"?: Record<string, string> }` and returns `PdfCompileResult` JSON (`{ ok: true, pdfBase64, warnings, pageCount? }` or `{ ok: false, errors, rawLogTail }`).

## Running with Docker Compose

Start for local host development (exposes `127.0.0.1:4100`):

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile pdf up -d --build latex-compiler
```

In production / internal-only Compose mode (`docker-compose.yml`), `latex-compiler` runs exclusively on the `pdf_internal` (`internal: true`) network with no outbound internet access, `1g` memory limit, `1.0` CPU limit, `read_only: true`, and `tmpfs` at `/tmp/jobs`. Internal services connect via `LATEX_COMPILER_URL=http://latex-compiler:4100` (and local dev via `LATEX_COMPILER_URL=http://localhost:4100`).

## Verification Script

### Quick `curl` check

```sh
curl -fsS http://localhost:4100/health

curl -fsS -X POST http://localhost:4100/compile \
  -H "Content-Type: application/json" \
  -d '{
    "tex": "\\documentclass{article}\n\\usepackage{fontspec,booktabs,geometry}\n\\geometry{margin=1in}\n\\begin{document}\n\\section*{Hello Satyaki}\nCompiled via LuaLaTeX.\n\\end{document}"
  }' | head -c 300
```

### Bun compile & PDF output check

```ts
// Run with: bun -e "..." or save as smoke.ts and run `bun run smoke.ts`
const baseUrl = process.env.LATEX_COMPILER_URL ?? "http://localhost:4100";

const health = await fetch(`${baseUrl}/health`);
console.log("Health:", await health.json());

const sampleTex = String.raw`\documentclass[11pt]{article}
\usepackage{fontspec}
\usepackage{geometry,booktabs,xcolor,tcolorbox}
\geometry{margin=1in}
\begin{document}
\begin{tcolorbox}[title=Verification]
Compiled cleanly with \textbf{LuaLaTeX}.
\end{tcolorbox}
\begin{tabular}{ll}
\toprule
Engine & Status \\
\midrule
lualatex & ready \\
\bottomrule
\end{tabular}
\end{document}`;

const res = await fetch(`${baseUrl}/compile`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ tex: sampleTex }),
});

const result = (await res.json()) as
  | { ok: true; pdfBase64: string; warnings: string[]; pageCount?: number }
  | { ok: false; errors: unknown[]; rawLogTail: string };

if (!result.ok) {
  console.error("Compilation failed:", result.errors, result.rawLogTail);
  process.exit(1);
}

const pdfBytes = Buffer.from(result.pdfBase64, "base64");
await Bun.write("sample-output.pdf", pdfBytes);
console.log(
  `Compiled OK (${pdfBytes.byteLength} bytes, pages=${result.pageCount ?? "?"}, warnings=${result.warnings.length})`,
);
```
