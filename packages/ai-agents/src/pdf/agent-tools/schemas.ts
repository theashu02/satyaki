import { PDF_LIMITS } from "@satyaki/types";
import { PDF_LATEX_TEMPLATES } from "../templates/index.js";
import { z } from "zod";

const TEMPLATE_IDS = PDF_LATEX_TEMPLATES.map((template) => template.id) as [
  string,
  ...string[],
];

export const ReadTexInputSchema = z.object({
  documentId: z.string().trim().min(1).optional(),
  version: z.number().int().positive().optional(),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
});

export const CreateFromTemplateInputSchema = z.object({
  templateId: z.enum(TEMPLATE_IDS),
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(300).optional(),
  author: z.string().trim().max(200).optional(),
  bodyTex: z.string().min(1),
  promptSummary: z.string().trim().min(1).max(300).optional(),
});

export const PatchTexInputSchema = z.object({
  find: z.string().min(1).optional(),
  replace: z.string().optional(),
  patches: z
    .array(
      z.object({
        find: z.string().min(1),
        replace: z.string(),
      }),
    )
    .min(1)
    .max(20)
    .optional(),
  promptSummary: z.string().trim().min(1).max(300).optional(),
});

export const FormatDataTableInputSchema = z.object({
  headers: z.array(z.string()).min(1).optional(),
  rows: z.array(z.array(z.string())).optional(),
  csv: z.string().min(1).optional(),
  caption: z.string().trim().max(300).optional(),
  align: z.array(z.enum(["l", "c", "r", "X"])).optional(),
});

export const ExtractUploadedPdfInputSchema = z.object({
  pdfBase64: z
    .string()
    .min(1)
    .max(Math.ceil((PDF_LIMITS.maxUploadBytes * 4) / 3) + 64)
    .optional(),
  storageKey: z.string().trim().min(1).optional(),
  filePath: z.string().trim().min(1).optional(),
  maxPages: z.number().int().positive().max(100).optional(),
  maxChars: z.number().int().min(500).max(64_000).optional(),
});

export const CompilePdfInputSchema = z.object({
  promptSummary: z.string().trim().min(1).max(300).optional(),
});
