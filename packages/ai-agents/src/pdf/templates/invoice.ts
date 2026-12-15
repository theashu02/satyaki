import {
  buildDocumentHeaderBlock,
  buildHyperrefMetadata,
  buildRunningHeaderFooter,
  buildSharedPreamble,
  SHARED_MACROS_DOC,
} from "./shared.js";
import type { BuildLatexDocumentParams, PdfLatexTemplate } from "./types.js";

const preamble = buildSharedPreamble({
  includeCharts: false,
  extraPreambleLines: [
    "% Invoice-specific Layout Macros",
    "\\newcommand{\\invoiceMeta}[3]{%",
    "  \\noindent\\begin{tabularx}{\\linewidth}{@{}X X X@{}}",
    "    {\\footnotesize\\sffamily\\color{BrandMuted}INVOICE NUMBER}\\par{\\bfseries\\color{BrandNavy}#1} &",
    "    {\\footnotesize\\sffamily\\color{BrandMuted}ISSUE DATE}\\par{\\bfseries\\color{BrandNavy}#2} &",
    "    {\\footnotesize\\sffamily\\color{BrandMuted}DUE DATE}\\par{\\bfseries\\color{BrandNavy}#3} \\\\",
    "  \\end{tabularx}\\par\\vspace{6pt}%",
    "}",
    "\\newcommand{\\invoiceParties}[2]{%",
    "  \\noindent\\begin{tabularx}{\\linewidth}{@{}X X@{}}",
    "    \\begin{tcolorbox}[colback=BrandSurface,colframe=BrandBorder,boxrule=0.6pt,arc=3pt,left=8pt,right=8pt,top=6pt,bottom=6pt]",
    "      {\\footnotesize\\bfseries\\sffamily\\color{BrandAccent}BILL FROM}\\par\\vspace{3pt}#1",
    "    \\end{tcolorbox} &",
    "    \\begin{tcolorbox}[colback=BrandSurface,colframe=BrandBorder,boxrule=0.6pt,arc=3pt,left=8pt,right=8pt,top=6pt,bottom=6pt]",
    "      {\\footnotesize\\bfseries\\sffamily\\color{BrandAccent}BILL TO}\\par\\vspace{3pt}#2",
    "    \\end{tcolorbox} \\\\",
    "  \\end{tabularx}\\par\\vspace{6pt}%",
    "}",
    "\\newcommand{\\invoiceTotals}[3]{%",
    "  \\par\\vspace{4pt}\\hfill\\begin{tabular}{@{}l r@{}}",
    "    \\toprule",
    "    Subtotal & #1 \\\\",
    "    Tax & #2 \\\\",
    "    \\midrule",
    "    \\textbf{\\color{BrandNavy}Total Due} & \\textbf{\\color{BrandNavy}#3} \\\\",
    "    \\bottomrule",
    "  \\end{tabular}\\par\\vspace{6pt}%",
    "}",
  ],
});

const availableMacrosDoc = [
  SHARED_MACROS_DOC,
  "",
  "Invoice-specific macros:",
  "- \\invoiceMeta{invoiceNumber}{issueDate}{dueDate} : 3-column metadata strip.",
  "- \\invoiceParties{billFromTex}{billToTex} : Side-by-side Bill From / Bill To cards (use \\\\ for address line breaks).",
  "- \\invoiceTotals{subtotal}{tax}{totalDue} : Right-aligned summary totals block.",
  "- Standard `booktabs` + `tabularx` line-item tables are supported.",
].join("\n");

export const invoiceTemplate: PdfLatexTemplate = {
  id: "invoice",
  name: "Invoice",
  description:
    "Commercial invoice template with billing parties, line-item tables, tax/total breakdown, and payment instructions.",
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
        footerLabel: "Invoice Document",
      }),
      buildDocumentHeaderBlock({
        eyebrow: "INVOICE",
        title: params.title,
        subtitle: params.subtitle,
        author: params.author,
      }),
      params.bodyTex.trim(),
      "\\end{document}",
    ].join("\n\n");
  },
};
