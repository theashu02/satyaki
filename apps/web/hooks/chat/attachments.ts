import type { GeminiAttachment } from "@/common/types";

export function isImageAttachment(file: GeminiAttachment): boolean {
  return file.mimeType.startsWith("image/") || Boolean(file.previewUrl);
}

export function classifyDocumentUploadFile(
  file: Pick<File, "name" | "type">,
): "pdf" | "csv" | "json" | null {
  const lowerName = file.name.toLowerCase();
  const mime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (lowerName.endsWith(".pdf") || mime === "application/pdf") {
    return "pdf";
  }
  if (
    lowerName.endsWith(".csv") ||
    mime === "text/csv" ||
    mime === "application/csv"
  ) {
    return "csv";
  }
  if (
    lowerName.endsWith(".json") ||
    mime === "application/json" ||
    mime === "text/json"
  ) {
    return "json";
  }
  return null;
}

export function isPdfAttachment(file: GeminiAttachment): boolean {
  return (
    file.mimeType === "application/pdf" ||
    file.documentAttachmentKind === "pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}
