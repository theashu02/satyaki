"use client";

import { Code2, Eye } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "./tabs";

type SourceMode = "code" | "latex";

export interface ArtifactViewTabsProps<T extends SourceMode> {
  value: "preview" | T;
  sourceMode: T;
  onValueChange: (value: "preview" | T) => void;
}

export function ArtifactViewTabs<T extends SourceMode>({
  value,
  sourceMode,
  onValueChange,
}: ArtifactViewTabsProps<T>) {
  const handleValueChange = (next: string) => {
    if (next === "preview") {
      onValueChange("preview");
    } else if (next === sourceMode) {
      onValueChange(sourceMode);
    }
  };

  return (
    <Tabs value={value} onValueChange={handleValueChange}>
      <TabsList className="h-8 rounded-full bg-gemini-surface p-0.5">
        <TabsTrigger
          value="preview"
          className="rounded-full px-3 text-xs data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
        >
          <Eye className="size-3.5" />
          <span>Preview</span>
        </TabsTrigger>
        <TabsTrigger
          value={sourceMode}
          className="rounded-full px-3 text-xs data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
        >
          <Code2 className="size-3.5" />
          <span>{sourceMode === "code" ? "Code" : "LaTeX"}</span>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
