export class AppError extends Error {
  readonly status: number;
  readonly errorCode: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    errorCode: string,
    message: string,
    options?: { cause?: unknown; details?: Record<string, unknown> },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.status = status;
    this.errorCode = errorCode;
    this.details = options?.details;
  }
}

export function unauthorizedError(
  message = "Authentication required.",
  errorCode = "FORBIDDEN",
): AppError {
  return new AppError(401, errorCode, message);
}

export function notFoundError(
  message: string,
  errorCode = "NOT_FOUND",
): AppError {
  return new AppError(404, errorCode, message);
}

export function badRequestError(
  message: string,
  errorCode = "BAD_REQUEST",
  cause?: unknown,
): AppError {
  return new AppError(400, errorCode, message, { cause });
}

export function getErrorMessage(
  error: unknown,
  fallback = "Unknown error",
): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return fallback;
}
