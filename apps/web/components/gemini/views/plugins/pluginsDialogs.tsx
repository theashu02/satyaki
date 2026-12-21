"use client";

import { useState, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/dialog";
import { Input } from "@repo/ui/input";
import { Textarea } from "@repo/ui/textarea";
import { createEntityId } from "@/common/utils/async";
import type { LocalCustomPlugin } from "./pluginCatalogMeta";

interface CreatePluginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateLocal: (plugin: LocalCustomPlugin) => void;
  onOpenCustomMcp: () => void;
}

export function CreatePluginDialog({
  open,
  onOpenChange,
  onCreateLocal,
  onOpenCustomMcp,
}: CreatePluginDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [endpoint, setEndpoint] = useState("");

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onCreateLocal({
      id: createEntityId("local"),
      name: cleanName,
      description:
        description.trim() || "Custom workspace plugin draft (local UI only).",
      categoryLabel: "Custom",
      endpointLabel: endpoint.trim() || "Local manifest",
      createdAt: Date.now(),
    });
    setName("");
    setDescription("");
    setEndpoint("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-medium text-gemini-text">
            Create plugin
          </DialogTitle>
          <DialogDescription className="text-sm text-gemini-text-subtle">
            Save a local plugin draft in this view or configure a live custom
            MCP server connection.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <label
              htmlFor="plugin-draft-name"
              className="text-xs font-medium text-gemini-text-muted"
            >
              Name
            </label>
            <Input
              id="plugin-draft-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Internal Docs Search"
              className="h-9 rounded-xl border-gemini-border bg-gemini-bg text-sm text-gemini-text"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="plugin-draft-description"
              className="text-xs font-medium text-gemini-text-muted"
            >
              Short description
            </label>
            <Textarea
              id="plugin-draft-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this plugin helps accomplish"
              className="rounded-xl border-gemini-border bg-gemini-bg text-sm text-gemini-text"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="plugin-draft-endpoint"
              className="text-xs font-medium text-gemini-text-muted"
            >
              MCP endpoint URL (optional)
            </label>
            <Input
              id="plugin-draft-endpoint"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="https://example.com/mcp"
              className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs text-gemini-text"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenCustomMcp();
              }}
              className="rounded-full text-xs text-gemini-text-muted hover:text-gemini-text"
            >
              Use full MCP setup
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="rounded-full text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="rounded-full bg-button-primary px-4 text-xs text-button-primary-foreground hover:bg-button-primary/90"
              >
                Save draft
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface UploadArchiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateLocal: (plugin: LocalCustomPlugin) => void;
}

export function UploadArchiveDialog({
  open,
  onOpenChange,
  onCreateLocal,
}: UploadArchiveDialogProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleImport = () => {
    if (!selectedFile) return;
    const baseName = selectedFile.name.replace(/\.(zip|json|tar\.gz)$/i, "");
    onCreateLocal({
      id: createEntityId("archive"),
      name: baseName || "Uploaded plugin",
      description: `Imported archive preview (${selectedFile.name})`,
      categoryLabel: "Custom",
      endpointLabel: selectedFile.name,
      createdAt: Date.now(),
    });
    setSelectedFile(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-medium text-gemini-text">
            Upload plugin archive
          </DialogTitle>
          <DialogDescription className="text-sm text-gemini-text-subtle">
            Select a local `.zip` or `manifest.json` package to preview it under
            Created by you.
          </DialogDescription>
        </DialogHeader>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gemini-border bg-gemini-bg/60 px-6 py-8 text-center transition-colors hover:bg-gemini-surface-hover">
          <Upload className="size-5 text-gemini-text-subtle" />
          <span className="text-sm font-medium text-gemini-text">
            {selectedFile ? selectedFile.name : "Choose archive or manifest"}
          </span>
          <span className="text-xs text-gemini-text-subtle">
            Supports .zip and .json files (local preview only)
          </span>
          <input
            type="file"
            accept=".zip,.json,application/json,application/zip"
            className="hidden"
            onChange={(e) => {
              setSelectedFile(e.target.files?.[0] ?? null);
            }}
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="rounded-full text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!selectedFile}
            onClick={handleImport}
            className="rounded-full bg-button-primary px-4 text-xs text-button-primary-foreground hover:bg-button-primary/90"
          >
            Add preview
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
