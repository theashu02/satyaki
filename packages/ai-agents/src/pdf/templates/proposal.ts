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
  extraPreambleLines: [
    "% Proposal-specific Macros",
    "\\newcommand{\\proposalMeta}[3]{%",
    "  \\begin{tcolorbox}[colback=BrandSurface,colframe=BrandBorder,boxrule=0.6pt,arc=3pt,left=10pt,right=10pt,top=6pt,bottom=6pt]%",
    "    \\begin{tabularx}{\\linewidth}{@{}X X X@{}}",
    "      {\\footnotesize\\sffamily\\color{BrandMuted}PREPARED FOR}\\par{\\bfseries\\color{BrandNavy}#1} &",
    "      {\\footnotesize\\sffamily\\color{BrandMuted}PREPARED BY}\\par{\\bfseries\\color{BrandNavy}#2} &",
    "      {\\footnotesize\\sffamily\\color{BrandMuted}TIMELINE}\\par{\\bfseries\\color{BrandNavy}#3} \\\\",
    "    \\end{tabularx}%",
    "  \\end{tcolorbox}\\par\\vspace{6pt}%",
    "}",
    "\\newcommand{\\proposalSignOff}[2]{%",
    "  \\par\\vspace{12pt}\\noindent\\begin{tabularx}{\\linewidth}{@{}X X@{}}",
    "    {\\footnotesize\\sffamily\\color{BrandMuted}PROVIDER ACCEPTANCE}\\par\\vspace{22pt}{\\color{BrandBorder}\\rule{0.9\\linewidth}{0.6pt}}\\par{\\small\\bfseries\\color{BrandNavy}#1}\\par{\\footnotesize\\color{BrandMuted}Signature \\& Date} &",
    "    {\\footnotesize\\sffamily\\color{BrandMuted}CLIENT ACCEPTANCE}\\par\\vspace{22pt}{\\color{BrandBorder}\\rule{0.9\\linewidth}{0.6pt}}\\par{\\small\\bfseries\\color{BrandNavy}#2}\\par{\\footnotesize\\color{BrandMuted}Signature \\& Date} \\\\",
    "  \\end{tabularx}\\par%",
    "}",
  ],
});

const availableMacrosDoc = [
  SHARED_MACROS_DOC,
  "",
  "Proposal-specific macros:",
  "- \\proposalMeta{clientName}{preparedBy}{timeline} : Summary metadata strip for client, owner, and timeline.",
  "- \\proposalSignOff{providerName}{clientName} : Two-column signature & acceptance sign-off block.",
  "- `pgfplots`, `tikz`, `booktabs`, `tabularx`, and `longtable` are supported for scope tables and milestone timelines.",
].join("\n");

export const proposalTemplate: PdfLatexTemplate = {
  id: "proposal",
  name: "Business Proposal",
  description:
    "Client proposal template covering scope of work, delivery timeline, pricing tables, and formal sign-off.",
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
        footerLabel: "Proposal",
      }),
      buildDocumentHeaderBlock({
        eyebrow: "PROPOSAL",
        title: params.title,
        subtitle: params.subtitle,
        author: params.author,
      }),
      params.bodyTex.trim(),
      "\\end{document}",
    ].join("\n\n");
  },
};
