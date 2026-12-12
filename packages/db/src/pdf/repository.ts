import type {
  PdfArtifactRecord,
  PdfArtifactVersionRecord,
  PdfErrorCode,
  PdfJobOperation,
  PdfJobRecord,
  PdfJobResult,
  PdfJobState,
  PdfPageIndexRecord,
  PdfTarget,
} from "@satyaki/types";

export interface EnqueuePdfJobInput {
  id: string;
  ownerId: string;
  chatId: string;
  requestId: string;
  payloadHash: string;
  operation: PdfJobOperation;
  inputRef: string;
  target: PdfTarget | null;
  maxAttempts?: number;
  stagedKeys?: string[];
}

export interface EnqueuePdfJobResult {
  job: PdfJobRecord;
  deduplicated: boolean;
}

export interface ClaimPdfJobParams {
  leaseToken: string;
  leaseMs: number;
  now?: Date;
}

export interface CommitCreateArtifactParams {
  jobId: string;
  leaseToken: string;
  artifact: PdfArtifactRecord;
  version: PdfArtifactVersionRecord;
  pageIndex?: PdfPageIndexRecord;
  result: PdfJobResult;
}

export interface CommitNewVersionParams {
  jobId: string;
  leaseToken: string;
  ownerId: string;
  chatId: string;
  artifactId: string;
  expectedBaseVersion: number;
  version: PdfArtifactVersionRecord;
  pageIndex?: PdfPageIndexRecord;
  isSigned?: boolean;
  hasUnsupportedForms?: boolean;
  result: PdfJobResult;
}

export type CommitResult =
  | { ok: true; job: PdfJobRecord }
  | { ok: false; errorCode: "STALE_LEASE" | "VERSION_CONFLICT" | "NOT_FOUND" };

export interface FailOrRetryJobParams {
  jobId: string;
  leaseToken: string;
  errorCode: PdfErrorCode;
  errorMessage: string;
  retryable: boolean;
  backoffMs?: number;
}

export interface StagedCleanupCandidate {
  jobId: string;
  keys: string[];
  updatedAt: string;
}

export class PdfRepositoryConflictError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = "PdfRepositoryConflictError";
    this.code = code;
  }
}

export interface PdfRepository {
  ensureIndexes(): Promise<void>;
  close(): Promise<void>;

  enqueueJob(input: EnqueuePdfJobInput): Promise<EnqueuePdfJobResult>;
  claimNextJob(params: ClaimPdfJobParams): Promise<PdfJobRecord | null>;
  renewJobLease(params: {
    jobId: string;
    leaseToken: string;
    leaseMs: number;
    now?: Date;
  }): Promise<boolean>;
  updateJobStage(params: {
    jobId: string;
    leaseToken: string;
    state: Extract<PdfJobState, "reading" | "rendering" | "verifying">;
    addStagedKeys?: string[];
  }): Promise<boolean>;

  commitCreateArtifact(params: CommitCreateArtifactParams): Promise<CommitResult>;
  commitNewVersion(params: CommitNewVersionParams): Promise<CommitResult>;
  completeNoOpJob(params: {
    jobId: string;
    leaseToken: string;
    result: PdfJobResult;
  }): Promise<CommitResult>;
  failOrRetryJob(params: FailOrRetryJobParams): Promise<PdfJobRecord | null>;

  getJobById(ownerId: string, jobId: string): Promise<PdfJobRecord | null>;
  getJobByRequestId(
    ownerId: string,
    chatId: string,
    requestId: string,
  ): Promise<PdfJobRecord | null>;

  getArtifactById(
    ownerId: string,
    artifactId: string,
  ): Promise<PdfArtifactRecord | null>;
  listArtifactsForChat(
    ownerId: string,
    chatId: string,
    limit?: number,
  ): Promise<PdfArtifactRecord[]>;

  getArtifactVersion(
    ownerId: string,
    artifactId: string,
    version: number,
  ): Promise<PdfArtifactVersionRecord | null>;
  listArtifactVersions(
    ownerId: string,
    artifactId: string,
    options?: { beforeVersion?: number; limit?: number },
  ): Promise<{ versions: PdfArtifactVersionRecord[]; nextCursor: number | null }>;

  getPageIndex(
    ownerId: string,
    artifactId: string,
    version: number,
    parserVersion: number,
  ): Promise<PdfPageIndexRecord | null>;

  listStagedCleanupCandidates(params: {
    olderThanIso: string;
    limit: number;
  }): Promise<StagedCleanupCandidate[]>;
  isStorageKeyReferenced(key: string): Promise<boolean>;
  markStagedKeysCleaned(jobId: string, cleanedKeys: string[]): Promise<void>;
}
