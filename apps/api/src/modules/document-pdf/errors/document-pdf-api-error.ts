import { AppError } from "../../../common/errors/app-error.js";

export class DocumentPdfApiError extends AppError {
  constructor(status: number, errorCode: string, message: string) {
    super(status, errorCode, message);
    this.name = "DocumentPdfApiError";
  }
}
