import {
  buildDocumentHeaderBlock,
  buildHyperrefMetadata,
  buildRunningHeaderFooter,
  buildSharedPreamble,
  SHARED_MACROS_DOC,
} from "./shared.js";
import type { BuildLatexDocumentParams, PdfLatexTemplate } from "./types.js";

const preamble = buildSharedPreamble({
  includeCharts: true,
});

const availableMacrosDoc = [
  SHARED_MACROS_DOC,
  "",
  "Chart & Data Support (Executive Report):",
  "- `pgfplots` and `tikz` are loaded with `compat=1.18` (e.g. `\\begin{tikzpicture}\\begin{axis}...\\end{axis}\\end{tikzpicture}`).",
  "- `booktabs` + `tabularx` + `longtable` are available for single-page and multi-page data tables.",
  "- Use `\\section{...}` and `\\subsection{...}` for automatic `hyperref` PDF bookmarks.",
].join("\n");

export const executiveReportTemplate: PdfLatexTemplate = {
  id: "executive-report",
  name: "Executive Report",
  description:
    "Structured report, research brief, and executive summary template with pgfplots charts, KPI cards, and booktabs tables.",
  preamble,
  availableMacrosDoc,
  buildDocument(params: BuildLatexDocumentParams): string {
    return [
      preamble,
      buildHyperrefMetadata({ title: params.title, author: params.author }),
      "\\begin{document}",
      buildRunningHeaderFooter({
        title: params.title,
        author: params.author,
      }),
      buildDocumentHeaderBlock({
        eyebrow: "EXECUTIVE REPORT",
        title: params.title,
        subtitle: params.subtitle,
        author: params.author,
      }),
      params.bodyTex.trim(),
      "\\end{document}",
    ].join("\n\n");
  },
};
