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
import { PLUGINS_DIALOGS_STYLES } from "@/css/views.styles";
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
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const cleanName = String(formData.get("name") ?? "").trim();
    if (!cleanName) return;
    const description = String(formData.get("description") ?? "").trim();
    const endpoint = String(formData.get("endpoint") ?? "").trim();

    onCreateLocal({
      id: createEntityId("local"),
      name: cleanName,
      description: description || "Custom workspace plugin draft (local UI only).",
      categoryLabel: "Custom",
      endpointLabel: endpoint || "Local manifest",
      createdAt: Date.now(),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={PLUGINS_DIALOGS_STYLES.content}>
        <DialogHeader>
          <DialogTitle className={PLUGINS_DIALOGS_STYLES.title}>Create plugin</DialogTitle>
          <DialogDescription className={PLUGINS_DIALOGS_STYLES.description}>
            Save a local plugin draft in this view or configure a live custom MCP server connection.
          </DialogDescription>
        </DialogHeader>

        <form key={String(open)} onSubmit={handleSubmit} className={PLUGINS_DIALOGS_STYLES.form}>
          <div className={PLUGINS_DIALOGS_STYLES.field}>
            <label htmlFor="plugin-draft-name" className={PLUGINS_DIALOGS_STYLES.label}>
              Name
            </label>
            <Input
              name="name"
              required
              placeholder="e.g., Internal Docs Search"
              className={PLUGINS_DIALOGS_STYLES.input}
            />
          </div>
          <div className={PLUGINS_DIALOGS_STYLES.field}>
            <label htmlFor="plugin-draft-description" className={PLUGINS_DIALOGS_STYLES.label}>
              Short description
            </label>
            <Textarea
              name="description"
              rows={2}
              placeholder="What this plugin helps accomplish"
              className={PLUGINS_DIALOGS_STYLES.textarea}
            />
          </div>
          <div className={PLUGINS_DIALOGS_STYLES.field}>
            <label htmlFor="plugin-draft-endpoint" className={PLUGINS_DIALOGS_STYLES.label}>
              MCP endpoint URL (optional)
            </label>
            <Input
              name="endpoint"
              placeholder="https://example.com/mcp"
              className={PLUGINS_DIALOGS_STYLES.inputMono}
            />
          </div>
          <div className={PLUGINS_DIALOGS_STYLES.footerBetween}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenCustomMcp();
              }}
              className={PLUGINS_DIALOGS_STYLES.linkBtn}
            >
              Use full MCP setup
            </Button>
            <div className={PLUGINS_DIALOGS_STYLES.actionGroup}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                className={PLUGINS_DIALOGS_STYLES.cancelBtn}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className={PLUGINS_DIALOGS_STYLES.submitBtn}>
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
      <DialogContent className={PLUGINS_DIALOGS_STYLES.content}>
        <DialogHeader>
          <DialogTitle className={PLUGINS_DIALOGS_STYLES.title}>Upload plugin archive</DialogTitle>
          <DialogDescription className={PLUGINS_DIALOGS_STYLES.description}>
            Select a local `.zip` or `manifest.json` package to preview it under Created by you.
          </DialogDescription>
        </DialogHeader>

        <label className={PLUGINS_DIALOGS_STYLES.dropzone}>
          <Upload className={PLUGINS_DIALOGS_STYLES.uploadIcon} />
          <span className={PLUGINS_DIALOGS_STYLES.fileTitle}>
            {selectedFile ? selectedFile.name : "Choose archive or manifest"}
          </span>
          <span className={PLUGINS_DIALOGS_STYLES.fileHint}>
            Supports .zip and .json files (local preview only)
          </span>
          <input
            type="file"
            accept=".zip,.json,application/json,application/zip"
            className={PLUGINS_DIALOGS_STYLES.hiddenInput}
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
        </label>

        <div className={PLUGINS_DIALOGS_STYLES.footerEnd}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className={PLUGINS_DIALOGS_STYLES.cancelBtn}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!selectedFile}
            onClick={handleImport}
            className={PLUGINS_DIALOGS_STYLES.submitBtn}
          >
            Add preview
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
