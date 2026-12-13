import { PdfValidationError, type PdfErrorCode } from "@satyaki/types";
import { PdfRenderError } from "../../services/pdf-rendering/gotenberg-client.js";
import { PdfVerificationError } from "../../services/pdf-verification/pdf-verifier.js";
import { PdfUploadEditError } from "../../services/upload-editing/pdf-editor.js";
import { PdfUploadInspectionError } from "../../services/upload-inspection/pdf-inspector.js";

export interface ClassifiedPdfJobError {
  code: PdfErrorCode;
  message: string;
  retryable: boolean;
}

export function classifyPdfJobError(error: unknown): ClassifiedPdfJobError {
  if (error instanceof PdfRenderError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
    };
  }
  if (
    error instanceof PdfValidationError ||
    error instanceof PdfVerificationError ||
    error instanceof PdfUploadInspectionError ||
    error instanceof PdfUploadEditError
  ) {
    return {
      code: error.code,
      message: error.message,
      retryable: false,
    };
  }
  return {
    code: "INTERNAL_ERROR",
    message: "PDF processing failed due to an unexpected worker error.",
    retryable: false,
  };
}
