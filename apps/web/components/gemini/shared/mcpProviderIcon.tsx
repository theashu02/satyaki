import {
  Database,
  FileText,
  GitBranch,
  Hash,
  Layers,
  PenTool,
  Plug,
} from "lucide-react";
import type { McpProviderId } from "@satyaki/types";

export function renderProviderIcon(
  providerId: McpProviderId,
  className = "size-4",
) {
  switch (providerId) {
    case "database":
      return <Database className={className} />;
    case "notion":
      return <FileText className={className} />;
    case "linear":
      return <Layers className={className} />;
    case "slack":
      return <Hash className={className} />;
    case "figma":
      return <PenTool className={className} />;
    case "github":
      return <GitBranch className={className} />;
    case "custom":
      return <Plug className={className} />;
  }
}
