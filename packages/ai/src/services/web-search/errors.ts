export type WebSearchErrorCode =
  | "WEB_ABORTED"
  | "WEB_INVALID_ARGS"
  | "WEB_PROVIDER_CREDENTIAL_MISSING"
  | "WEB_PROVIDER_ERROR";

export class WebSearchError extends Error {
  readonly code: WebSearchErrorCode;

  constructor(
    message: string,
    code: WebSearchErrorCode,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WebSearchError";
    this.code = code;
  }
}
