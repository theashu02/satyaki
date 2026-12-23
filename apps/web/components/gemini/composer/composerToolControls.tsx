"use client";

import { memo } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { APP_ROUTES, type GeminiToolOption } from "@/common";
import { setActiveTool } from "@/store/slices/composerSlice";
import { useAppDispatch } from "@/store/hooks";
import { ComposerToolChip } from "./composerToolChip";
import { renderGeminiToolIcon, UploadToolsMenu } from "./uploadToolsMenu";

const ImageComposerControls = dynamic(
  () => import("./imageComposerControls").then((mod) => mod.ImageComposerControls),
  { ssr: false, loading: () => null },
);

export const ComposerToolControls = memo(function ComposerToolControls({
  menuPlacement,
  isImageMode,
  isWebSearchEnabled,
  hasActiveConnectors,
  isStreaming,
  activeToolMeta,
  onTriggerUpload,
  onAfterSelectTool,
}: {
  menuPlacement: "up" | "down";
  isImageMode: boolean;
  isWebSearchEnabled: boolean;
  hasActiveConnectors: boolean;
  isStreaming: boolean;
  activeToolMeta: GeminiToolOption | null;
  onTriggerUpload: () => void;
  onAfterSelectTool: () => void;
}) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();

  const clearImageTool = () => {
    dispatch(setActiveTool(null));
    if (pathname === APP_ROUTES.image) router.push(APP_ROUTES.chat);
  };
  const clearWebSearch = () => {
    if (isStreaming || isImageMode) return;
    dispatch(setActiveTool(null));
    onAfterSelectTool();
  };

  return (
    <div className="satyaki-composer-leading flex shrink-0 items-center gap-1.5">
      <UploadToolsMenu
        menuPlacement={menuPlacement}
        imageMode={isImageMode}
        connectorsActive={hasActiveConnectors}
        onTriggerUpload={onTriggerUpload}
        onAfterSelectTool={onAfterSelectTool}
      />
      {isImageMode && activeToolMeta ? (
        <>
          <Tooltip>
            <TooltipTrigger
              render={
                <ComposerToolChip
                  label="Images"
                  leadingIcon={renderGeminiToolIcon(activeToolMeta.id)}
                  removable
                  onClick={clearImageTool}
                />
              }
            />
            <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
              Create images · FLUX.1 schnell (click to exit)
            </TooltipContent>
          </Tooltip>
          <ImageComposerControls menuPlacement={menuPlacement} isStreaming={isStreaming} />
        </>
      ) : isWebSearchEnabled ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <ComposerToolChip
                label="Search"
                leadingIcon={<Globe className="size-4 shrink-0" strokeWidth={2.8} />}
                removable
                disabled={isStreaming}
                onClick={clearWebSearch}
              />
            }
          />
          <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
            Web search enabled
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
});
