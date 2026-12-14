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
    "% Interactive AcroForm Defaults (hyperref Form)",
    "\\renewcommand*{\\DefaultHeightofText}{16pt}",
    "\\renewcommand*{\\DefaultWidthofText}{7cm}",
    "\\renewcommand*{\\DefaultHeightofCheckBox}{11pt}",
    "\\renewcommand*{\\DefaultWidthofCheckBox}{11pt}",
    "\\renewcommand*{\\DefaultHeightofChoiceMenu}{16pt}",
    "\\renewcommand*{\\DefaultWidthofChoiceMenu}{7cm}",
    "\\def\\DefaultOptionsofText{bordercolor={0.79 0.83 0.88},backgroundcolor={0.97 0.98 0.99},borderwidth=0.75}",
    "\\def\\DefaultOptionsofCheckBox{bordercolor={0.39 0.45 0.54},backgroundcolor={0.97 0.98 0.99},borderwidth=0.75}",
    "\\def\\DefaultOptionsofChoiceMenu{combo,bordercolor={0.79 0.83 0.88},backgroundcolor={0.97 0.98 0.99},borderwidth=0.75}",
  ],
});

const availableMacrosDoc = [
  SHARED_MACROS_DOC,
  "",
  "Interactive AcroForm Controls (wrapped automatically in `\\begin{Form}...\\end{Form}`):",
  "- \\TextField[name=field_id,width=7cm]{Label:} : Single-line text input field (add `multiline=true,height=48pt` for multi-line).",
  "- \\CheckBox[name=agree_terms]{I agree to the terms} : Interactive checkbox.",
  "- \\ChoiceMenu[combo,name=role,width=7cm]{Role:}{Engineer,Manager,Director} : Dropdown/combo choice menu.",
  "- Do not emit `\\begin{Form}` or `\\end{Form}` manually; `buildDocument` wraps `bodyTex` in `Form` automatically.",
].join("\n");

export const interactiveFormTemplate: PdfLatexTemplate = {
  id: "interactive-form",
  name: "Interactive Form",
  description:
    "Fillable AcroForm PDF template powered by hyperref Form controls (TextField, CheckBox, ChoiceMenu).",
  preamble,
  availableMacrosDoc,
  buildDocument(params: BuildLatexDocumentParams): string {
    const trimmedBody = params.bodyTex.trim();
    const hasFormWrapper = /\\begin\{Form\}/.test(trimmedBody);
    const wrappedBody = hasFormWrapper
      ? trimmedBody
      : ["\\begin{Form}", trimmedBody, "\\end{Form}"].join("\n\n");

    return [
      preamble,
      buildHyperrefMetadata({ title: params.title, author: params.author }),
      "\\begin{document}",
      buildRunningHeaderFooter({
        title: params.title,
        author: params.author,
        footerLabel: "Interactive Form",
      }),
      buildDocumentHeaderBlock({
        eyebrow: "INTERACTIVE FORM",
        title: params.title,
        subtitle: params.subtitle,
        author: params.author,
      }),
      wrappedBody,
      "\\end{document}",
    ].join("\n\n");
  },
};
