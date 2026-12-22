"use client";

import { memo } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { Globe, X } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { APP_ROUTES, type GeminiToolOption } from "@/common";
import { setActiveTool } from "@/store/slices/composerSlice";
import { useAppDispatch } from "@/store/hooks";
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
                <Button
                  variant="ghost"
                  onClick={clearImageTool}
                  className="group/chip text-gemini-text hover:text-gemini-text inline-flex h-9 items-center gap-1.5 rounded-full border-0 bg-black/8 px-3 py-0 text-[14px] font-medium transition-colors duration-150 hover:bg-black/14 active:translate-y-0 dark:bg-white/12 dark:text-[#e6e6e6] dark:hover:bg-white/18"
                >
                  {renderGeminiToolIcon(activeToolMeta.id)}
                  <span>Images</span>
                  <span className="bg-gemini-text text-gemini-bg inline-flex size-4 items-center justify-center rounded-full transition-all duration-150 sm:hidden sm:bg-transparent sm:text-current sm:group-hover/chip:inline-flex">
                    <X className="size-3" />
                  </span>
                </Button>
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
              <Button
                variant="ghost"
                size="xs"
                disabled={isStreaming}
                onClick={clearWebSearch}
                className="border-gemini-accent/40 bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active h-8 gap-1.5 rounded-full border px-2.5 text-xs font-medium shadow-xs disabled:opacity-50"
              >
                <Globe className="size-3.5 shrink-0" />
                <span>Search</span>
                <X className="size-3 opacity-80" />
              </Button>
            }
          />
          <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
            Web search enabled (click to disable)
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
});
