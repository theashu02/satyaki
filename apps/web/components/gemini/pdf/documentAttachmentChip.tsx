"use client";

import { memo } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import type { GeminiAttachment } from "@/common";
import { DOCUMENT_ATTACHMENT_CHIP_STYLES } from "@/css/pdf.styles";
import { Button } from "@repo/ui/button";

const KIND_ICONS = {
  csv: FileSpreadsheet,
  json: FileCode2,
  pdf: FileText,
  txt: FileText,
} as const;

const STAGE_META = {
  uploading: {
    Icon: Loader2,
    className: DOCUMENT_ATTACHMENT_CHIP_STYLES.statusUploading,
    label: "Uploading",
  },
  error: {
    Icon: AlertCircle,
    className: DOCUMENT_ATTACHMENT_CHIP_STYLES.statusError,
    label: "Error",
  },
  ready: {
    Icon: CheckCircle2,
    className: DOCUMENT_ATTACHMENT_CHIP_STYLES.statusReady,
    label: null,
  },
} as const;

export const DocumentAttachmentChip = memo(function DocumentAttachmentChip({
  file,
  onRemove,
}: {
  file: GeminiAttachment;
  onRemove: (id: string) => void;
}) {
  const stage = file.documentUploadStage ?? "ready";
  const { Icon: StatusIcon, className: statusClass, label: stageLabel } = STAGE_META[stage];
  const KindIcon = file.documentAttachmentKind ? KIND_ICONS[file.documentAttachmentKind] : FileText;

  return (
    <Badge
      variant="outline"
      title={file.documentUploadError ?? file.name}
      className={DOCUMENT_ATTACHMENT_CHIP_STYLES.badge}
    >
      <StatusIcon className={statusClass} />
      <KindIcon className={DOCUMENT_ATTACHMENT_CHIP_STYLES.kindIcon} />
      <span className={DOCUMENT_ATTACHMENT_CHIP_STYLES.name}>{file.name}</span>

      <span className={DOCUMENT_ATTACHMENT_CHIP_STYLES.pill}>
        {stageLabel ?? file.documentAttachmentKind?.toUpperCase() ?? "FILE"}
      </span>

      <Button
        onClick={() => onRemove(file.id)}
        variant="ghost"
        size="icon"
        className={DOCUMENT_ATTACHMENT_CHIP_STYLES.removeBtn}
      >
        <X className={DOCUMENT_ATTACHMENT_CHIP_STYLES.removeIcon} />
      </Button>
    </Badge>
  );
});
