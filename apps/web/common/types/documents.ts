export interface GeminiAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
  documentAttachmentId?: string;
  documentAttachmentKind?: "pdf" | "txt" | "csv" | "json";
  documentUploadStage?: "uploading" | "ready" | "error";
  documentUploadError?: string;
}

export interface GeminiCanvasArtifact {
  id: string;
  title: string;
  language: string;
  kind: "code" | "document" | "html";
  content: string;
  updatedAt: number;
}
