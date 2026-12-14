import { executiveReportTemplate } from "./executive-report.js";
import { interactiveFormTemplate } from "./interactive-form.js";
import { invoiceTemplate } from "./invoice.js";
import { proposalTemplate } from "./proposal.js";
import type { PdfLatexTemplate } from "./types.js";

export * from "./types.js";
export { executiveReportTemplate } from "./executive-report.js";
export { invoiceTemplate } from "./invoice.js";
export { proposalTemplate } from "./proposal.js";
export { interactiveFormTemplate } from "./interactive-form.js";

export const PDF_LATEX_TEMPLATES: readonly PdfLatexTemplate[] = [
  executiveReportTemplate,
  invoiceTemplate,
  proposalTemplate,
  interactiveFormTemplate,
] as const;

export const PDF_LATEX_TEMPLATE_MAP: ReadonlyMap<string, PdfLatexTemplate> =
  new Map(PDF_LATEX_TEMPLATES.map((template) => [template.id, template]));

export function getPdfLatexTemplate(
  templateId: string,
): PdfLatexTemplate | undefined {
  return PDF_LATEX_TEMPLATE_MAP.get(templateId);
}
