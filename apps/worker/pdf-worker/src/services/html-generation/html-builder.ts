import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { Block, GeneratedPdfSource } from "@satyaki/types";
import type {
  BuiltHtmlDocument,
  BundledHtmlAsset,
} from "../../common/types/rendering.js";

export type {
  BuiltHtmlDocument,
  BundledHtmlAsset,
} from "../../common/types/rendering.js";

const requireFromHere = createRequire(import.meta.url);

interface FontSpec {
  assetName: string;
  family: string;
  weight: 400 | 700;
  packagePath: string;
}

const BUNDLED_FONT_SPECS: readonly FontSpec[] = [
  {
    assetName: "noto-sans-latin-400.woff2",
    family: "SatyakiNotoSans",
    weight: 400,
    packagePath: "@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2",
  },
  {
    assetName: "noto-sans-latin-700.woff2",
    family: "SatyakiNotoSans",
    weight: 700,
    packagePath: "@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2",
  },
  {
    assetName: "noto-sans-latin-ext-400.woff2",
    family: "SatyakiNotoSans",
    weight: 400,
    packagePath: "@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff2",
  },
  {
    assetName: "noto-sans-devanagari-400.woff2",
    family: "SatyakiNotoDevanagari",
    weight: 400,
    packagePath:
      "@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2",
  },
  {
    assetName: "noto-sans-devanagari-700.woff2",
    family: "SatyakiNotoDevanagari",
    weight: 700,
    packagePath:
      "@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-700-normal.woff2",
  },
];

let cachedFontAssets: BundledHtmlAsset[] | null = null;

async function loadBundledFontAssets(): Promise<BundledHtmlAsset[]> {
  if (cachedFontAssets) return cachedFontAssets;
  const loaded: BundledHtmlAsset[] = [];

  for (const spec of BUNDLED_FONT_SPECS) {
    try {
      const resolved = requireFromHere.resolve(spec.packagePath);
      const buf = await readFile(resolved);
      loaded.push({
        filename: spec.assetName,
        bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        contentType: "font/woff2",
      });
    } catch {
      // Skip optional weight if unavailable
    }
  }

  cachedFontAssets = loaded;
  return loaded;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Applies safe inline bold formatting (**text**) strictly AFTER full HTML escaping.
 */
function formatEscapedInlineText(raw: string): string {
  return escapeHtml(raw).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
}

/**
 * Strips leading/trailing pageBreak blocks and collapses adjacent pageBreaks so
 * Chromium never emits blank pages or drops trailing breaks.
 */
export function normalizeRenderableBlocks(blocks: readonly Block[]): Block[] {
  const result: Block[] = [];
  let hasContent = false;
  let pendingBreak: Block | null = null;

  for (const block of blocks) {
    if (block.kind === "pageBreak") {
      if (hasContent) {
        pendingBreak = block;
      }
      continue;
    }
    if (pendingBreak) {
      result.push(pendingBreak);
      pendingBreak = null;
    }
    result.push(block);
    hasContent = true;
  }

  return result;
}

function renderBlock(block: Block): string {
  switch (block.kind) {
    case "heading": {
      const tag = block.level === 1 ? "h1" : "h2";
      return `<${tag} class="pdf-h${block.level}" data-block-id="${escapeHtml(block.id)}">${formatEscapedInlineText(block.text)}</${tag}>`;
    }
    case "paragraph": {
      const paragraphs = block.text
        .split(/\n{2,}/)
        .map((chunk) => formatEscapedInlineText(chunk).replace(/\n/g, "<br/>"));
      return `<div class="pdf-paragraph-group" data-block-id="${escapeHtml(block.id)}">${paragraphs
        .map((p) => `<p class="pdf-p">${p}</p>`)
        .join("")}</div>`;
    }
    case "list": {
      const items = block.items
        .map((item) => `<li class="pdf-li">${formatEscapedInlineText(item)}</li>`)
        .join("");
      return `<ul class="pdf-ul" data-block-id="${escapeHtml(block.id)}">${items}</ul>`;
    }
    case "table": {
      const headCells = block.columns
        .map((col) => `<th scope="col">${formatEscapedInlineText(col)}</th>`)
        .join("");
      const bodyRows = block.rows
        .map(
          (row) =>
            `<tr>${row
              .map((cell) => `<td>${formatEscapedInlineText(cell)}</td>`)
              .join("")}</tr>`,
        )
        .join("");
      return `<div class="pdf-table-wrap" data-block-id="${escapeHtml(block.id)}"><table class="pdf-table"><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>`;
    }
    case "pageBreak": {
      return `<div class="pdf-page-break" data-block-id="${escapeHtml(block.id)}" aria-hidden="true"></div>`;
    }
  }
}

function buildFontFaceCss(assets: readonly BundledHtmlAsset[]): string {
  const assetNames = new Set(assets.map((a) => a.filename));
  const rules: string[] = [];

  for (const spec of BUNDLED_FONT_SPECS) {
    if (!assetNames.has(spec.assetName)) continue;
    rules.push(`@font-face {
  font-family: "${spec.family}";
  font-style: normal;
  font-weight: ${spec.weight};
  font-display: block;
  src: url("${spec.assetName}") format("woff2");
}`);
  }

  return rules.join("\n");
}

function buildPrintCss(
  source: GeneratedPdfSource,
  assets: readonly BundledHtmlAsset[],
): string {
  const pageSizeCss = source.pageSize === "Letter" ? "letter" : "A4";
  const isLetter = source.template === "letter";
  const pageMargins = isLetter ? "20mm 20mm 20mm 20mm" : "15mm 16mm 16mm 16mm";
  const fontFaceCss = buildFontFaceCss(assets);

  return `${fontFaceCss}

@page {
  size: ${pageSizeCss};
  margin: ${pageMargins};
}

* {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  background: #ffffff;
  color: #111827;
  font-family: "SatyakiNotoSans", "SatyakiNotoDevanagari", "Noto Sans", "Noto Sans Devanagari", system-ui, sans-serif;
  font-size: ${isLetter ? "10.5pt" : "10pt"};
  line-height: 1.55;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.pdf-doc {
  width: 100%;
  overflow-wrap: anywhere;
  word-break: normal;
}

.pdf-header {
  border-bottom: ${isLetter ? "1px solid #d1d5db" : "2px solid #1d4ed8"};
  padding-bottom: 10pt;
  margin-bottom: 16pt;
}

.pdf-doc-title {
  margin: 0;
  font-size: ${isLetter ? "16pt" : "18pt"};
  font-weight: 700;
  line-height: 1.25;
  color: #0f172a;
}

.pdf-doc-meta {
  margin: 4pt 0 0;
  font-size: 8.5pt;
  color: #475569;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.pdf-h1 {
  margin: 16pt 0 7pt;
  font-size: 14pt;
  font-weight: 700;
  line-height: 1.3;
  color: #0f172a;
  break-after: avoid;
  page-break-after: avoid;
}

.pdf-h2 {
  margin: 13pt 0 5pt;
  font-size: 11.5pt;
  font-weight: 700;
  line-height: 1.35;
  color: #1e293b;
  break-after: avoid;
  page-break-after: avoid;
}

.pdf-p {
  margin: 0 0 8pt;
  orphans: 3;
  widows: 3;
}

.pdf-ul {
  margin: 4pt 0 10pt;
  padding-left: 18pt;
}

.pdf-li {
  margin: 0 0 4pt;
}

.pdf-table-wrap {
  margin: 10pt 0 14pt;
  width: 100%;
}

.pdf-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 9pt;
}

.pdf-table thead {
  display: table-header-group;
}

.pdf-table tr {
  break-inside: avoid;
  page-break-inside: avoid;
}

.pdf-table th {
  text-align: left;
  font-weight: 700;
  background: #f1f5f9;
  color: #0f172a;
  border: 1px solid #cbd5e1;
  padding: 5.5pt 7pt;
  vertical-align: top;
}

.pdf-table td {
  border: 1px solid #cbd5e1;
  padding: 5pt 7pt;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.pdf-table tbody tr:nth-child(even) td {
  background: #f8fafc;
}

.pdf-page-break {
  break-before: page;
  page-break-before: always;
  height: 0;
  margin: 0;
  padding: 0;
}`;
}

export async function buildTrustedPdfHtml(params: {
  title: string;
  source: GeneratedPdfSource;
}): Promise<BuiltHtmlDocument> {
  const assets = await loadBundledFontAssets();
  const css = buildPrintCss(params.source, assets);
  const normalizedBlocks = normalizeRenderableBlocks(params.source.blocks);
  const bodyHtml = normalizedBlocks.map(renderBlock).join("\n");
  const templateLabel =
    params.source.template === "letter" ? "Letter" : "Report";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(params.title)}</title>
<style>
${css}
</style>
</head>
<body>
<main class="pdf-doc pdf-template-${params.source.template}">
  <header class="pdf-header">
    <h1 class="pdf-doc-title">${escapeHtml(params.title)}</h1>
    <p class="pdf-doc-meta">${templateLabel} · ${params.source.pageSize}</p>
  </header>
  ${bodyHtml}
</main>
</body>
</html>`;

  return { html, assets };
}
