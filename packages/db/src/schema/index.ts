import { artifactDocuments, artifactRevisions } from "./document-artifacts.js";
import { generatedImages } from "./generated-images.js";
import { mcpConnectors } from "./mcp-connectors.js";

export {
  artifactDocuments,
  artifactRevisions,
  type ArtifactDocumentInsert,
  type ArtifactDocumentRow,
  type ArtifactRevisionInsert,
  type ArtifactRevisionRow,
} from "./document-artifacts.js";
export { generatedImages } from "./generated-images.js";
export { mcpConnectors } from "./mcp-connectors.js";

export const schema = {
  artifactDocuments,
  artifactRevisions,
  generatedImages,
  mcpConnectors,
};
