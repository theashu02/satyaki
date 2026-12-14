export interface BuildLatexDocumentParams {
  title: string;
  subtitle?: string;
  author?: string;
  bodyTex: string;
}

export interface PdfLatexTemplate {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly preamble: string;
  readonly availableMacrosDoc: string;
  buildDocument(params: BuildLatexDocumentParams): string;
}
