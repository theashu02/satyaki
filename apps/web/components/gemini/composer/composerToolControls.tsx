"use client";

import { memo, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import {
  APP_ROUTES,
  type GeminiToolId,
  type GeminiToolOption,
} from "@/common";
import { COMPOSER_TOOL_CONTROLS_STYLES as s } from "@/css/composer.styles";
import { ComposerToolChip } from "./composerToolChip";
import { renderGeminiToolIcon, UploadToolsMenu } from "./uploadToolsMenu";

const ImageComposerControls = dynamic(
  () => import("./imageComposerControls").then((mod) => mod.ImageComposerControls),
  { ssr: false, loading: () => null },
);

export interface ToolChipDisplaySpec {
  id: GeminiToolId;
  label: string;
  leadingIcon: ReactNode;
  tooltip: string;
  ariaLabel: string;
  disabled: boolean;
  showImageControls?: boolean;
}

const TOOL_CHIP_CONFIG: Partial<
  Record<
    GeminiToolId,
    {
      label: string;
      tooltip: string;
      ariaLabel: string;
      showImageControls?: boolean;
      disableWhileStreaming?: boolean;
    }
  >
> = {
  "create-images": {
    label: "Images",
    tooltip: "Create images",
    ariaLabel: "Exit create images",
    showImageControls: true,
    disableWhileStreaming: false,
  },
  "web-search": {
    label: "Search",
    tooltip: "Web search enabled",
    ariaLabel: "Disable web search",
  },
};

export function resolveToolChipSpec(
  activeToolMeta: GeminiToolOption | null,
  isStreaming: boolean,
): ToolChipDisplaySpec | null {
  if (!activeToolMeta) return null;

  const config = TOOL_CHIP_CONFIG[activeToolMeta.id];
  return {
    id: activeToolMeta.id,
    label: config?.label ?? activeToolMeta.label,
    leadingIcon: renderGeminiToolIcon(activeToolMeta.id),
    tooltip: config?.tooltip ?? `${activeToolMeta.label} enabled (click to exit)`,
    ariaLabel: config?.ariaLabel ?? `Remove ${activeToolMeta.label}`,
    disabled: config?.disableWhileStreaming === false ? false : isStreaming,
    showImageControls: config?.showImageControls,
  };
}

export const ComposerToolControls = memo(function ComposerToolControls({
  menuPlacement,
  isImageMode,
  hasActiveConnectors,
  isStreaming,
  activeToolMeta,
  onTriggerUpload,
  onAfterSelectTool,
  onClearTool,
  children,
}: {
  menuPlacement: "up" | "down";
  isImageMode: boolean;
  hasActiveConnectors: boolean;
  isStreaming: boolean;
  activeToolMeta: GeminiToolOption | null;
  onTriggerUpload: () => void;
  onAfterSelectTool: () => void;
  onClearTool: (toolId: GeminiToolId) => void;
  children?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const chipSpec = resolveToolChipSpec(activeToolMeta, isStreaming);

  const handleChipClick = () => {
    if (!chipSpec || chipSpec.disabled) return;
    onClearTool(chipSpec.id);

    if (chipSpec.id === "create-images") {
      if (pathname === APP_ROUTES.image) router.push(APP_ROUTES.chat);
    } else {
      onAfterSelectTool();
    }
  };

  return (
    <div className={s.root}>
      <UploadToolsMenu
        menuPlacement={menuPlacement}
        imageMode={isImageMode}
        connectorsActive={hasActiveConnectors}
        onTriggerUpload={onTriggerUpload}
        onAfterSelectTool={onAfterSelectTool}
      />
      {chipSpec ? (
        <>
          <Tooltip>
            <TooltipTrigger
              render={
                <ComposerToolChip
                  label={chipSpec.label}
                  leadingIcon={chipSpec.leadingIcon}
                  removable
                  disabled={chipSpec.disabled}
                  aria-label={chipSpec.ariaLabel}
                  onClick={handleChipClick}
                />
              }
            />
            <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
              {chipSpec.tooltip}
            </TooltipContent>
          </Tooltip>
          {chipSpec.showImageControls ? (
            <ImageComposerControls
              menuPlacement={menuPlacement}
              isStreaming={isStreaming}
            />
          ) : null}
        </>
      ) : null}
      {children}
    </div>
  );
});
