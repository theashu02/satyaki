import type { LanguageModel } from "@satyaki/ai";
import type { DocumentAgentServices } from "@satyaki/ai-agents";

export interface LatexPdfCandidateContext {
  ownerId: string;
  chatId: string;
  requestId: string;
  activeArtifactId?: string;
  selectedVersion?: number;
  services: DocumentAgentServices;
  modelOverride?: LanguageModel;
  resolveUploadedPdf?: (reference: string) => Promise<Uint8Array>;
}
