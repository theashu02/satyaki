import { escapeLatex, escapeLatexMetadata } from "../utils/escape-latex.js";

export interface BuildBasePreambleOptions {
  includeCharts?: boolean;
  extraPackages?: readonly string[];
  extraPreambleLines?: readonly string[];
}

export const SHARED_MACROS_DOC = [
  "Reusable macros available in all templates:",
  "- \\kpiCard{label}{value}{delta} : Styled metric card (place inside tabularx X columns or minipages for side-by-side KPIs).",
  "- \\calloutBox[Optional Title]{Body text} : Highlighted slate/blue callout box (breakable across pages).",
  "- \\sectionDivider : Subtle horizontal slate divider rule.",
].join("\n");

export function buildSharedPreamble(options?: BuildBasePreambleOptions): string {
  const lines: string[] = [
    "\\documentclass[11pt,a4paper]{article}",
    "\\usepackage{fontspec}",
    "\\IfFontExistsTF{Latin Modern Sans}{\\setsansfont{Latin Modern Sans}}{}",
    "\\usepackage[margin=0.8in,headheight=15pt,footskip=24pt]{geometry}",
    "\\usepackage{xcolor}",
    "\\usepackage{graphicx}",
    "\\usepackage{booktabs}",
    "\\usepackage{longtable}",
    "\\usepackage{tabularx}",
    "\\usepackage{tcolorbox}",
    "\\tcbuselibrary{skins,breakable}",
    ...(options?.includeCharts
      ? ["\\usepackage{tikz}", "\\usepackage{pgfplots}", "\\pgfplotsset{compat=1.18}"]
      : []),
    ...(options?.extraPackages ?? []),
    "\\usepackage{titlesec}",
    "\\usepackage{enumitem}",
    "\\usepackage{fancyhdr}",
    "\\usepackage{microtype}",
    "\\usepackage{lastpage}",
    "\\usepackage{parskip}",
    "\\usepackage[colorlinks=true,linkcolor=BrandAccent,urlcolor=BrandAccent,citecolor=BrandAccent,bookmarksopen=true,bookmarksnumbered=true]{hyperref}",
    "",
    "% Locked Slate/Navy Brand Palette",
    "\\definecolor{BrandNavy}{HTML}{0F172A}",
    "\\definecolor{BrandSlate}{HTML}{334155}",
    "\\definecolor{BrandMuted}{HTML}{64748B}",
    "\\definecolor{BrandAccent}{HTML}{1E40AF}",
    "\\definecolor{BrandSurface}{HTML}{F8FAFC}",
    "\\definecolor{BrandBorder}{HTML}{CBD5E1}",
    "\\definecolor{BrandAccentSoft}{HTML}{EFF6FF}",
    "",
    "% Typography & Section Styling",
    "\\color{BrandSlate}",
    "\\setlist[itemize]{leftmargin=1.4em,itemsep=3pt,topsep=4pt}",
    "\\setlist[enumerate]{leftmargin=1.5em,itemsep=3pt,topsep=4pt}",
    "\\titleformat{\\section}{\\large\\bfseries\\sffamily\\color{BrandNavy}}{\\thesection}{0.6em}{}[\\vspace{2pt}{\\color{BrandBorder}\\titlerule[0.6pt]}]",
    "\\titleformat{\\subsection}{\\normalsize\\bfseries\\sffamily\\color{BrandNavy}}{\\thesubsection}{0.5em}{}",
    "\\titlespacing*{\\section}{0pt}{14pt}{6pt}",
    "\\titlespacing*{\\subsection}{0pt}{10pt}{4pt}",
    "",
    "% Locked Reusable Macros",
    "\\newcommand{\\kpiCard}[3]{%",
    "  \\begin{tcolorbox}[colback=BrandSurface,colframe=BrandBorder,boxrule=0.6pt,arc=3pt,left=8pt,right=8pt,top=6pt,bottom=6pt,boxsep=2pt]%",
    "    {\\footnotesize\\sffamily\\color{BrandMuted}#1}\\par\\vspace{2pt}%",
    "    {\\Large\\bfseries\\sffamily\\color{BrandNavy}#2}\\par\\vspace{2pt}%",
    "    {\\footnotesize\\color{BrandSlate}#3}%",
    "  \\end{tcolorbox}%",
    "}",
    "\\newcommand{\\calloutBox}[2][Key Takeaway]{%",
    "  \\begin{tcolorbox}[enhanced,breakable,colback=BrandAccentSoft,colframe=BrandAccent,colbacktitle=BrandAccentSoft,coltitle=BrandNavy,fonttitle=\\bfseries\\sffamily\\small,title={#1},boxrule=0pt,leftrule=2.5pt,arc=2pt,left=10pt,right=10pt,top=6pt,bottom=6pt,titlerule=0pt]%",
    "    #2%",
    "  \\end{tcolorbox}%",
    "}",
    "\\newcommand{\\sectionDivider}{%",
    "  \\par\\vspace{0.5em}\\noindent{\\color{BrandBorder}\\rule{\\linewidth}{0.6pt}}\\par\\vspace{0.5em}%",
    "}",
    "",
    ...(options?.extraPreambleLines ?? []),
  ];

  return lines.join("\n").trim();
}

export function buildDocumentHeaderBlock(params: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  author?: string;
}): string {
  const safeTitle = escapeLatex(params.title.trim());
  const safeSubtitle = params.subtitle?.trim()
    ? escapeLatex(params.subtitle.trim())
    : "";
  const safeAuthor = params.author?.trim()
    ? escapeLatex(params.author.trim())
    : "";

  const lines: string[] = [
    "\\noindent{\\color{BrandAccent}\\rule{\\linewidth}{2pt}}\\par\\vspace{6pt}",
  ];

  if (params.eyebrow) {
    lines.push(
      `{\\footnotesize\\bfseries\\sffamily\\color{BrandAccent}${escapeLatex(params.eyebrow)}}\\par\\vspace{2pt}`,
    );
  }

  lines.push(
    `{\\LARGE\\bfseries\\sffamily\\color{BrandNavy}${safeTitle}}\\par`,
  );

  if (safeSubtitle) {
    lines.push(
      `\\vspace{4pt}{\\normalsize\\color{BrandMuted}${safeSubtitle}}\\par`,
    );
  }

  const metaParts: string[] = [];
  if (safeAuthor) {
    metaParts.push(`Prepared by: ${safeAuthor}`);
  }
  metaParts.push("Date: \\today");

  lines.push(
    `\\vspace{4pt}{\\footnotesize\\sffamily\\color{BrandMuted}${metaParts.join(" \\quad|\\quad ")}}\\par`,
  );
  lines.push("\\vspace{4pt}\\sectionDivider");

  return lines.join("\n");
}

export function buildRunningHeaderFooter(params: {
  title: string;
  author?: string;
  footerLabel?: string;
}): string {
  const safeTitle = escapeLatexMetadata(params.title);
  const safeLeftFoot = params.footerLabel
    ? escapeLatex(params.footerLabel)
    : params.author?.trim()
      ? escapeLatexMetadata(params.author)
      : "Generated Document";

  return [
    "\\pagestyle{fancy}",
    "\\fancyhf{}",
    `\\fancyhead[L]{\\footnotesize\\sffamily\\color{BrandMuted}${safeTitle}}`,
    "\\fancyhead[R]{\\footnotesize\\sffamily\\color{BrandMuted}\\today}",
    `\\fancyfoot[L]{\\footnotesize\\sffamily\\color{BrandMuted}${safeLeftFoot}}`,
    "\\fancyfoot[R]{\\footnotesize\\sffamily\\color{BrandMuted}Page \\thepage\\ of \\pageref*{LastPage}}",
    "\\renewcommand{\\headrulewidth}{0.4pt}",
    "\\renewcommand{\\footrulewidth}{0.4pt}",
    "\\renewcommand{\\headrule}{\\hbox to\\headwidth{\\color{BrandBorder}\\leaders\\hrule height \\headrulewidth\\hfill}}",
    "\\renewcommand{\\footrule}{\\hbox to\\headwidth{\\color{BrandBorder}\\leaders\\hrule height \\footrulewidth\\hfill}}",
    "\\thispagestyle{plain}",
  ].join("\n");
}

export function buildHyperrefMetadata(params: {
  title: string;
  author?: string;
}): string {
  const safeTitle = escapeLatexMetadata(params.title);
  const safeAuthor = escapeLatexMetadata(params.author ?? "");
  return `\\hypersetup{pdftitle={${safeTitle}},pdfauthor={${safeAuthor}}}`;
}
