import { randomBytes } from "node:crypto";

export function makeBlockId(): string {
  return "blk_" + randomBytes(6).toString("hex");
}

export function makeArtifactId(): string {
  return "pdf_" + randomBytes(9).toString("hex");
}
