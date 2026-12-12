import { z } from "zod";

export const PDF_LIMITS = {
  maxTitleLength: 200,
  maxChangeSummaryLength: 300,
  maxBlocks: 200,
  maxHeadingLength: 300,
  maxParagraphLength: 8_000,
  maxListItems: 100,
  maxListItemLength: 1_000,
  maxTableColumns: 12,
  maxTableRows: 200,
  maxTableCellLength: 500,
  maxPageBreaks: 50,
  maxSourceJsonBytes: 256 * 1024,
  maxPatchOperations: 40,
  maxUploadEditOperations: 40,
  maxUploadBytes: 20 * 1024 * 1024,
  maxPages: 250,
  maxReadChars: 16_000,
  maxReadPageNumbers: 20,
  maxReadBlockIds: 40,
  maxSearchQueryLength: 200,
  maxStampTextLength: 300,
  minStampFontSize: 8,
  maxStampFontSize: 48,
  maxFieldValueLength: 4_000,
  maxTextBytesPerPage: 200_000,
  maxExpectedPageCount: 250,
} as const;

export const PDF_TEMPLATE_VERSION = 1;
export const PDF_PARSER_VERSION = 1;

export const PdfPageSizeSchema = z.enum(["A4", "Letter"]);
export type PdfPageSize = z.infer<typeof PdfPageSizeSchema>;

export const PdfTemplateSchema = z.enum(["report", "letter"]);
export type PdfTemplate = z.infer<typeof PdfTemplateSchema>;

export const PdfModeSchema = z.enum(["generated", "uploaded"]);
export type PdfMode = z.infer<typeof PdfModeSchema>;

export const BlockIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, "Block ID must be alphanumeric with _ or -");

const SafeTextLineSchema = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((v) => !v.includes("\u0000"), "Null bytes are not allowed");

const SafeTableCellSchema = z
  .string()
  .max(PDF_LIMITS.maxTableCellLength)
  .refine((v) => !v.includes("\u0000"), "Null bytes are not allowed");

const TableColumnsSchema = z
  .array(SafeTextLineSchema(PDF_LIMITS.maxTableCellLength))
  .min(1)
  .max(PDF_LIMITS.maxTableColumns);

const TableRowsSchema = z
  .array(z.array(SafeTableCellSchema).min(1).max(PDF_LIMITS.maxTableColumns))
  .max(PDF_LIMITS.maxTableRows);

function validateTableWidths(
  val: { columns: string[]; rows: string[][] },
  ctx: z.RefinementCtx,
): void {
  const expected = val.columns.length;
  for (let i = 0; i < val.rows.length; i++) {
    const row = val.rows[i];
    if (row && row.length !== expected) {
      ctx.addIssue({
        code: "custom",
        path: ["rows", i],
        message: `Table row ${i} has ${row.length} cells, expected ${expected} to match columns.`,
      });
    }
  }
}

export const NewHeadingBlockSchema = z
  .object({
    kind: z.literal("heading"),
    text: SafeTextLineSchema(PDF_LIMITS.maxHeadingLength),
    level: z.union([z.literal(1), z.literal(2)]),
  })
  .strict();

export const NewParagraphBlockSchema = z
  .object({
    kind: z.literal("paragraph"),
    text: SafeTextLineSchema(PDF_LIMITS.maxParagraphLength),
  })
  .strict();

export const NewListBlockSchema = z
  .object({
    kind: z.literal("list"),
    items: z
      .array(SafeTextLineSchema(PDF_LIMITS.maxListItemLength))
      .min(1)
      .max(PDF_LIMITS.maxListItems),
  })
  .strict();

export const NewTableBlockSchema = z
  .object({
    kind: z.literal("table"),
    columns: TableColumnsSchema,
    rows: TableRowsSchema,
  })
  .strict()
  .superRefine(validateTableWidths);

export const NewPageBreakBlockSchema = z
  .object({
    kind: z.literal("pageBreak"),
  })
  .strict();

export const NewBlockSchema = z.discriminatedUnion("kind", [
  NewHeadingBlockSchema,
  NewParagraphBlockSchema,
  NewListBlockSchema,
  NewTableBlockSchema,
  NewPageBreakBlockSchema,
]);
export type NewBlock = z.infer<typeof NewBlockSchema>;

export const HeadingBlockSchema = z
  .object({
    id: BlockIdSchema,
    kind: z.literal("heading"),
    text: SafeTextLineSchema(PDF_LIMITS.maxHeadingLength),
    level: z.union([z.literal(1), z.literal(2)]),
  })
  .strict();

export const ParagraphBlockSchema = z
  .object({
    id: BlockIdSchema,
    kind: z.literal("paragraph"),
    text: SafeTextLineSchema(PDF_LIMITS.maxParagraphLength),
  })
  .strict();

export const ListBlockSchema = z
  .object({
    id: BlockIdSchema,
    kind: z.literal("list"),
    items: z
      .array(SafeTextLineSchema(PDF_LIMITS.maxListItemLength))
      .min(1)
      .max(PDF_LIMITS.maxListItems),
  })
  .strict();

export const TableBlockSchema = z
  .object({
    id: BlockIdSchema,
    kind: z.literal("table"),
    columns: TableColumnsSchema,
    rows: TableRowsSchema,
  })
  .strict()
  .superRefine(validateTableWidths);

export const PageBreakBlockSchema = z
  .object({
    id: BlockIdSchema,
    kind: z.literal("pageBreak"),
  })
  .strict();

export const BlockSchema = z.discriminatedUnion("kind", [
  HeadingBlockSchema,
  ParagraphBlockSchema,
  ListBlockSchema,
  TableBlockSchema,
  PageBreakBlockSchema,
]);
export type Block = z.infer<typeof BlockSchema>;

function validateBlockCollectionBounds(
  blocks: readonly (Block | NewBlock)[],
  ctx: z.RefinementCtx,
  checkUniqueIds: boolean,
): void {
  let pageBreaks = 0;
  const seenIds = new Set<string>();

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block) continue;
    if (block.kind === "pageBreak") {
      pageBreaks += 1;
      if (pageBreaks > PDF_LIMITS.maxPageBreaks) {
        ctx.addIssue({
          code: "custom",
          path: [i],
          message: `Exceeded maximum page breaks (${PDF_LIMITS.maxPageBreaks}).`,
        });
      }
    }
    if (checkUniqueIds && "id" in block) {
      if (seenIds.has(block.id)) {
        ctx.addIssue({
          code: "custom",
          path: [i, "id"],
          message: `Duplicate block ID "${block.id}".`,
        });
      }
      seenIds.add(block.id);
    }
  }

  const byteSize = new TextEncoder().encode(JSON.stringify(blocks)).byteLength;
  if (byteSize > PDF_LIMITS.maxSourceJsonBytes) {
    ctx.addIssue({
      code: "custom",
      message: `Structured PDF content exceeds maximum size of ${PDF_LIMITS.maxSourceJsonBytes} bytes.`,
    });
  }
}

export const GeneratedPdfSourceSchema = z
  .object({
    mode: z.literal("generated"),
    pageSize: PdfPageSizeSchema,
    template: PdfTemplateSchema,
    templateVersion: z.number().int().min(1).max(100),
    blocks: z
      .array(BlockSchema)
      .min(1)
      .max(PDF_LIMITS.maxBlocks)
      .superRefine((blocks, ctx) =>
        validateBlockCollectionBounds(blocks, ctx, true),
      ),
  })
  .strict();
export type GeneratedPdfSource = z.infer<typeof GeneratedPdfSourceSchema>;

export const UploadedPdfSourceSchema = z
  .object({
    mode: z.literal("uploaded"),
    originalFileKey: z.string().min(1).max(512),
  })
  .strict();
export type UploadedPdfSource = z.infer<typeof UploadedPdfSourceSchema>;

export const PdfSourceSchema = z.discriminatedUnion("mode", [
  GeneratedPdfSourceSchema,
  UploadedPdfSourceSchema,
]);
export type PdfSource = z.infer<typeof PdfSourceSchema>;

export const PdfTargetSchema = z
  .object({
    artifactId: z.string().trim().min(1).max(128),
    baseVersion: z.number().int().min(1).max(100_000),
  })
  .strict();
export type PdfTarget = z.infer<typeof PdfTargetSchema>;

export const CreatePdfInputSchema = z
  .object({
    title: SafeTextLineSchema(PDF_LIMITS.maxTitleLength),
    template: PdfTemplateSchema.default("report"),
    pageSize: PdfPageSizeSchema.default("A4"),
    expectedPageCount: z
      .number()
      .int()
      .min(1)
      .max(PDF_LIMITS.maxExpectedPageCount)
      .optional(),
    changeSummary: SafeTextLineSchema(PDF_LIMITS.maxChangeSummaryLength).optional(),
    blocks: z
      .array(NewBlockSchema)
      .min(1)
      .max(PDF_LIMITS.maxBlocks)
      .superRefine((blocks, ctx) =>
        validateBlockCollectionBounds(blocks, ctx, false),
      ),
  })
  .strict();
export type CreatePdfInput = z.infer<typeof CreatePdfInputSchema>;

export const PdfPatchOpSchema = z.discriminatedUnion("op", [
  z
    .object({
      op: z.literal("replace"),
      targetId: BlockIdSchema,
      block: NewBlockSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal("insertAfter"),
      afterId: BlockIdSchema.nullable(),
      block: NewBlockSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal("move"),
      targetId: BlockIdSchema,
      afterId: BlockIdSchema.nullable(),
    })
    .strict(),
  z
    .object({
      op: z.literal("remove"),
      targetId: BlockIdSchema,
    })
    .strict(),
]);
export type PdfPatchOp = z.infer<typeof PdfPatchOpSchema>;

export const PatchPdfInputSchema = z
  .object({
    target: PdfTargetSchema,
    operations: z
      .array(PdfPatchOpSchema)
      .min(1)
      .max(PDF_LIMITS.maxPatchOperations),
    expectedPageCount: z
      .number()
      .int()
      .min(1)
      .max(PDF_LIMITS.maxExpectedPageCount)
      .optional(),
    changeSummary: SafeTextLineSchema(PDF_LIMITS.maxChangeSummaryLength).optional(),
  })
  .strict();
export type PatchPdfInput = z.infer<typeof PatchPdfInputSchema>;

export const PdfStampAnchorSchema = z.enum([
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "center",
]);
export type PdfStampAnchor = z.infer<typeof PdfStampAnchorSchema>;

const PositivePageNumberSchema = z.number().int().min(1).max(PDF_LIMITS.maxPages);

const UniquePageNumbersSchema = z
  .array(PositivePageNumberSchema)
  .min(1)
  .max(PDF_LIMITS.maxPages)
  .superRefine((pages, ctx) => {
    const seen = new Set<number>();
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      if (p === undefined) continue;
      if (seen.has(p)) {
        ctx.addIssue({
          code: "custom",
          path: [i],
          message: `Duplicate page number ${p}.`,
        });
      }
      seen.add(p);
    }
  });

export const UploadEditOpSchema = z.discriminatedUnion("op", [
  z
    .object({
      op: z.literal("setTextField"),
      fieldName: SafeTextLineSchema(256),
      value: z
        .string()
        .max(PDF_LIMITS.maxFieldValueLength)
        .refine((v) => !v.includes("\u0000"), "Null bytes are not allowed"),
    })
    .strict(),
  z
    .object({
      op: z.literal("setCheckbox"),
      fieldName: SafeTextLineSchema(256),
      checked: z.boolean(),
    })
    .strict(),
  z
    .object({
      op: z.literal("addTextStamp"),
      pageNumber: PositivePageNumberSchema,
      text: SafeTextLineSchema(PDF_LIMITS.maxStampTextLength),
      anchor: PdfStampAnchorSchema.default("top-right"),
      marginX: z.number().finite().min(0).max(300).default(24),
      marginY: z.number().finite().min(0).max(300).default(24),
      fontSize: z
        .number()
        .finite()
        .min(PDF_LIMITS.minStampFontSize)
        .max(PDF_LIMITS.maxStampFontSize)
        .default(11),
    })
    .strict(),
  z
    .object({
      op: z.literal("deletePages"),
      pageNumbers: UniquePageNumbersSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal("reorderPages"),
      pageOrder: UniquePageNumbersSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal("rotatePages"),
      pageNumbers: UniquePageNumbersSchema,
      degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]),
    })
    .strict(),
]);
export type UploadEditOp = z.infer<typeof UploadEditOpSchema>;

export const EditUploadedPdfInputSchema = z
  .object({
    target: PdfTargetSchema,
    operations: z
      .array(UploadEditOpSchema)
      .min(1)
      .max(PDF_LIMITS.maxUploadEditOperations),
    changeSummary: SafeTextLineSchema(PDF_LIMITS.maxChangeSummaryLength).optional(),
  })
  .strict();
export type EditUploadedPdfInput = z.infer<typeof EditUploadedPdfInputSchema>;

export const ReadPdfInputSchema = z
  .object({
    artifactId: z.string().trim().min(1).max(128),
    version: z.number().int().min(1).max(100_000).optional(),
    mode: z
      .enum(["outline", "blocks", "pages", "fields", "search"])
      .default("outline"),
    blockIds: z.array(BlockIdSchema).max(PDF_LIMITS.maxReadBlockIds).optional(),
    pageNumbers: z
      .array(PositivePageNumberSchema)
      .max(PDF_LIMITS.maxReadPageNumbers)
      .optional(),
    query: SafeTextLineSchema(PDF_LIMITS.maxSearchQueryLength).optional(),
    maxChars: z
      .number()
      .int()
      .min(200)
      .max(PDF_LIMITS.maxReadChars)
      .default(6_000),
  })
  .strict();
export type ReadPdfInput = z.infer<typeof ReadPdfInputSchema>;

export type PdfErrorCode =
  | "VERSION_CONFLICT"
  | "UNREAD_REVISION"
  | "STALE_REVISION"
  | "READ_ONLY_REVISION"
  | "READ_ONLY_SIGNED_PDF"
  | "UNSUPPORTED_FORM"
  | "ENCRYPTED_PDF"
  | "MALFORMED_PDF"
  | "FILE_TOO_LARGE"
  | "PAGE_LIMIT_EXCEEDED"
  | "INVALID_BLOCK_TARGET"
  | "INVALID_TABLE_WIDTH"
  | "INVALID_FIELD"
  | "INVALID_STAMP_BOUNDS"
  | "INVALID_PAGE_OPERATION"
  | "RENDER_TIMEOUT"
  | "RENDER_FAILED"
  | "VERIFICATION_FAILED"
  | "IDEMPOTENCY_CONFLICT"
  | "WRITE_LIMIT_EXCEEDED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "TRANSIENT_ERROR"
  | "INTERNAL_ERROR";

export type PdfJobOperation =
  | "create_pdf"
  | "patch_pdf"
  | "upload_inspect"
  | "edit_uploaded_pdf";

export type PdfJobState =
  | "queued"
  | "reading"
  | "rendering"
  | "verifying"
  | "ready"
  | "failed";

export interface PdfFieldDescriptor {
  name: string;
  kind: "text" | "checkbox" | "radio" | "dropdown" | "signature" | "unknown";
  readOnly: boolean;
  required: boolean;
  maxLength?: number;
  value?: string | boolean;
  supported: boolean;
}

export interface PdfPageSummary {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  rotation: 0 | 90 | 180 | 270;
  cropBox?: { x: number; y: number; width: number; height: number };
  text: string;
  charCount: number;
  needsOcrOrVisualInspection: boolean;
}

export interface PdfPageIndexRecord {
  ownerId: string;
  artifactId: string;
  version: number;
  parserVersion: number;
  pageCount: number;
  isSigned: boolean;
  hasUnsupportedForms: boolean;
  fields: PdfFieldDescriptor[];
  pages: PdfPageSummary[];
  createdAt: string;
}

export interface PdfArtifactRecord {
  id: string;
  ownerId: string;
  chatId: string;
  title: string;
  mode: PdfMode;
  latestVersion: number;
  isSigned?: boolean;
  hasUnsupportedForms?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PdfArtifactVersionRecord {
  artifactId: string;
  ownerId: string;
  chatId: string;
  version: number;
  parentVersion: number | null;
  sourceKey: string;
  fileKey: string;
  sha256: string;
  byteLength: number;
  pageCount: number;
  changeSummary: string;
  jobId: string;
  createdAt: string;
}

export interface PdfJobResult {
  artifactId: string;
  version: number;
  pageCount: number;
  title: string;
  mode: PdfMode;
  sha256: string;
  unchanged?: boolean;
  isSigned?: boolean;
  hasUnsupportedForms?: boolean;
  flaggedScanPages?: number[];
}

export interface PdfJobRecord {
  id: string;
  ownerId: string;
  chatId: string;
  requestId: string;
  payloadHash: string;
  operation: PdfJobOperation;
  inputRef: string;
  target: PdfTarget | null;
  state: PdfJobState;
  attempt: number;
  maxAttempts: number;
  leaseToken: string | null;
  leaseUntil: string | null;
  nextAttemptAt: string | null;
  result: PdfJobResult | null;
  errorCode: PdfErrorCode | null;
  errorMessage: string | null;
  stagedKeys: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PdfJobPublicStatus {
  jobId: string;
  operation: PdfJobOperation;
  state: PdfJobState;
  artifactId: string | null;
  version: number | null;
  title: string | null;
  mode: PdfMode | null;
  pageCount: number | null;
  unchanged?: boolean;
  isSigned?: boolean;
  hasUnsupportedForms?: boolean;
  flaggedScanPages?: number[];
  errorCode: PdfErrorCode | null;
  errorMessage: string | null;
  updatedAt: string;
}

export interface PdfArtifactVersionSummary {
  version: number;
  parentVersion: number | null;
  pageCount: number;
  byteLength: number;
  sha256: string;
  changeSummary: string;
  jobId: string;
  createdAt: string;
}

export interface PdfArtifactMetadataResponse {
  artifact: {
    id: string;
    chatId: string;
    title: string;
    mode: PdfMode;
    latestVersion: number;
    isSigned: boolean;
    hasUnsupportedForms: boolean;
    createdAt: string;
    updatedAt: string;
  };
  versions: PdfArtifactVersionSummary[];
  nextCursor: number | null;
}

export interface PdfStageEventData {
  jobId: string;
  operation: PdfJobOperation;
  stage: PdfJobState;
  artifactId?: string;
  version?: number;
  title?: string;
  mode?: PdfMode;
  pageCount?: number;
  unchanged?: boolean;
  errorCode?: PdfErrorCode;
  errorMessage?: string;
}

export interface PdfPatchApplyResult {
  blocks: Block[];
  changed: boolean;
  addedIds: string[];
  removedIds: string[];
  modifiedIds: string[];
}

export class PdfValidationError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = "PdfValidationError";
    this.code = code;
  }
}

export function assignBlockIds(
  blocks: readonly NewBlock[],
  createId: () => string,
): Block[] {
  return blocks.map((block) => ({
    ...block,
    id: createId(),
  })) as Block[];
}

export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

export function normalizePdfRotation(angle: number): 0 | 90 | 180 | 270 {
  const mod = ((Math.round(angle) % 360) + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

/**
 * Pure, deterministic batch patch applier for generated PDF block lists.
 * Applies all operations to a deep copy so the source snapshot is never mutated.
 */
export function applyPdfPatchOperations(
  existingBlocks: readonly Block[],
  operations: readonly PdfPatchOp[],
  createId: () => string,
): PdfPatchApplyResult {
  const originalJson = JSON.stringify(existingBlocks);
  const working: Block[] = JSON.parse(originalJson) as Block[];
  const existingIds = new Set(working.map((b) => b.id));
  const addedIds: string[] = [];
  const removedIds: string[] = [];
  const modifiedIds = new Set<string>();

  for (const op of operations) {
    switch (op.op) {
      case "replace": {
        const idx = working.findIndex((b) => b.id === op.targetId);
        if (idx === -1) {
          throw new PdfValidationError(
            "INVALID_BLOCK_TARGET",
            `Cannot replace missing block "${op.targetId}".`,
          );
        }
        const replacement = { ...op.block, id: op.targetId } as Block;
        working[idx] = replacement;
        modifiedIds.add(op.targetId);
        break;
      }
      case "insertAfter": {
        let newId = createId();
        while (existingIds.has(newId)) {
          newId = createId();
        }
        existingIds.add(newId);
        const inserted = { ...op.block, id: newId } as Block;
        if (op.afterId === null) {
          working.unshift(inserted);
        } else {
          const idx = working.findIndex((b) => b.id === op.afterId);
          if (idx === -1) {
            throw new PdfValidationError(
              "INVALID_BLOCK_TARGET",
              `Cannot insertAfter missing block "${op.afterId}".`,
            );
          }
          working.splice(idx + 1, 0, inserted);
        }
        addedIds.push(newId);
        break;
      }
      case "move": {
        const fromIdx = working.findIndex((b) => b.id === op.targetId);
        if (fromIdx === -1) {
          throw new PdfValidationError(
            "INVALID_BLOCK_TARGET",
            `Cannot move missing block "${op.targetId}".`,
          );
        }
        if (op.afterId === op.targetId) {
          continue;
        }
        const [moved] = working.splice(fromIdx, 1);
        if (!moved) continue;
        if (op.afterId === null) {
          working.unshift(moved);
        } else {
          const destIdx = working.findIndex((b) => b.id === op.afterId);
          if (destIdx === -1) {
            throw new PdfValidationError(
              "INVALID_BLOCK_TARGET",
              `Cannot move block "${op.targetId}" after missing block "${op.afterId}".`,
            );
          }
          working.splice(destIdx + 1, 0, moved);
        }
        modifiedIds.add(op.targetId);
        break;
      }
      case "remove": {
        const idx = working.findIndex((b) => b.id === op.targetId);
        if (idx === -1) {
          throw new PdfValidationError(
            "INVALID_BLOCK_TARGET",
            `Cannot remove missing block "${op.targetId}".`,
          );
        }
        working.splice(idx, 1);
        removedIds.push(op.targetId);
        break;
      }
    }
  }

  if (working.length === 0) {
    throw new PdfValidationError(
      "INVALID_BLOCK_TARGET",
      "A generated PDF must contain at least one block.",
    );
  }

  const parsed = GeneratedPdfSourceSchema.shape.blocks.safeParse(working);
  if (!parsed.success) {
    throw new PdfValidationError(
      "INVALID_BLOCK_TARGET",
      parsed.error.issues[0]?.message ?? "Patched PDF blocks failed validation.",
    );
  }

  const changed = JSON.stringify(parsed.data) !== originalJson;
  return {
    blocks: parsed.data,
    changed,
    addedIds,
    removedIds,
    modifiedIds: [...modifiedIds],
  };
}
