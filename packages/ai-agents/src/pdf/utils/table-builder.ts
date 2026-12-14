import { escapeLatex } from "./escape-latex.js";

export type TableColumnAlignment = "l" | "c" | "r" | "X";

export interface BuildLatexTableInput {
  headers: readonly string[];
  rows: readonly (readonly string[])[];
  caption?: string;
  align?: readonly TableColumnAlignment[] | string;
}

const VALID_ALIGNMENTS = new Set<string>(["l", "c", "r", "X"]);

function normalizeAlignments(
  columnCount: number,
  align?: readonly TableColumnAlignment[] | string,
): TableColumnAlignment[] {
  if (align === undefined) {
    if (columnCount === 1) {
      return ["X"];
    }
    return ["X", ...Array<TableColumnAlignment>(columnCount - 1).fill("l")];
  }

  const rawList =
    typeof align === "string"
      ? align
          .trim()
          .split(/\s+/)
          .flatMap((part) => (part.length > 1 ? part.split("") : [part]))
          .filter(Boolean)
      : [...align];

  if (rawList.length !== columnCount) {
    throw new Error(
      `Table align length (${rawList.length}) must match headers length (${columnCount}).`,
    );
  }

  const validated: TableColumnAlignment[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || !VALID_ALIGNMENTS.has(item)) {
      throw new Error(
        `Invalid table alignment "${item ?? ""}" at column ${i}. Expected l, c, r, or X.`,
      );
    }
    validated.push(item as TableColumnAlignment);
  }

  return validated;
}

/**
 * Converts structured headers/rows into a safely escaped `booktabs` + `tabularx`
 * LaTeX table.
 */
export function buildLatexTable(input: BuildLatexTableInput): string {
  if (input.headers.length === 0) {
    throw new Error("Table must contain at least one header column.");
  }

  const colCount = input.headers.length;
  for (let i = 0; i < input.rows.length; i++) {
    const row = input.rows[i];
    if (!row || row.length !== colCount) {
      throw new Error(
        `Table row ${i} has ${row?.length ?? 0} cell(s), expected ${colCount} to match headers.`,
      );
    }
  }

  const colSpec = normalizeAlignments(colCount, input.align).join(" ");
  const headerLine = input.headers
    .map((h) => `\\textbf{${escapeLatex(h)}}`)
    .join(" & ");

  const bodyLines = input.rows.map(
    (row) => `${row.map((cell) => escapeLatex(cell)).join(" & ")} \\\\`,
  );

  const tabularBlock = [
    `\\begin{tabularx}{\\linewidth}{${colSpec}}`,
    "\\toprule",
    `${headerLine} \\\\`,
    "\\midrule",
    ...bodyLines,
    "\\bottomrule",
    "\\end{tabularx}",
  ];

  if (input.caption && input.caption.trim().length > 0) {
    return [
      "\\begin{table}[htbp]",
      "\\centering",
      `\\caption{${escapeLatex(input.caption.trim())}}`,
      ...tabularBlock,
      "\\end{table}",
    ].join("\n");
  }

  return [
    "\\noindent",
    ...tabularBlock,
  ].join("\n");
}

/**
 * Parses an RFC-4180 style CSV string into trimmed rows of cell strings.
 */
export function parseCsvRows(csv: string): string[][] {
  const normalized = csv.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]!;
    if (inQuotes) {
      if (ch === '"') {
        const next = normalized[i + 1];
        if (next === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\n") {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unterminated quoted field.");
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

/**
 * Converts a CSV string (first row as headers, remaining rows as data) into
 * an escaped `booktabs` + `tabularx` LaTeX table.
 */
export function buildLatexTableFromCsv(
  csv: string,
  options?: {
    caption?: string;
    align?: readonly TableColumnAlignment[] | string;
  },
): string {
  const parsedRows = parseCsvRows(csv);
  const headers = parsedRows[0];
  if (!headers || headers.length === 0) {
    throw new Error("CSV input must contain a header row.");
  }
  const rows = parsedRows.slice(1);
  return buildLatexTable({
    headers,
    rows,
    ...(options?.caption !== undefined ? { caption: options.caption } : {}),
    ...(options?.align !== undefined ? { align: options.align } : {}),
  });
}
