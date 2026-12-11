"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { Plug, Settings2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Separator } from "@repo/ui/separator";
import { cn } from "@repo/ui/utils";
import { resolveActiveConnectorIds } from "@/hooks/compareStreamHelpers";
import { useConnectorsListQuery } from "@/hooks/queries/connectors";
import {
  disableConnectorId,
  enableConnectorId,
} from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setSettingsTab } from "@/store/workspaceUiSlice";
import { ConnectorPickerItem } from "./connectorPickerItem";

interface ConnectorPickerMenuProps {
  menuPlacement: "up" | "down";
  disabled?: boolean;
}

export const ConnectorPickerMenu = memo(function ConnectorPickerMenu({
  menuPlacement,
  disabled = false,
}: ConnectorPickerMenuProps) {
  const dispatch = useAppDispatch();
  const enabledConnectorIds = useAppSelector(
    (state) => state.composer.enabledConnectorIds,
  );
  const excludedConnectorIds = useAppSelector(
    (state) => state.composer.excludedConnectorIds,
  );
  const { data: connectors = [] } = useConnectorsListQuery();
  const [open, setOpen] = useState(false);

  const visibleConnectors = useMemo(
    () =>
      connectors.filter(
        (conn) => conn.enabled && conn.status !== "disconnected",
      ),
    [connectors],
  );

  const activeIds = useMemo(
    () =>
      new Set(
        resolveActiveConnectorIds(
          connectors,
          excludedConnectorIds,
          enabledConnectorIds,
        ),
      ),
    [connectors, excludedConnectorIds, enabledConnectorIds],
  );

  const activeCount = useMemo(
    () => visibleConnectors.filter((c) => activeIds.has(c.id)).length,
    [visibleConnectors, activeIds],
  );

  const handleToggleConnector = useCallback(
    (connectorId: string, nextActive: boolean) => {
      dispatch(
        nextActive
          ? enableConnectorId(connectorId)
          : disableConnectorId(connectorId),
      );
    },
    [dispatch],
  );

  const handleOpenSettings = useCallback(() => {
    setOpen(false);
    dispatch(setSettingsTab("apps"));
  }, [dispatch]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label="Select MCP connectors"
            className={cn(
              "h-8 gap-1.5 rounded-full px-2.5 text-xs font-medium transition-[background-color,border-color,color] duration-150 motion-reduce:transition-none",
              activeCount > 0
                ? "border border-gemini-accent/40 bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active/90"
                : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
            )}
          >
            <Plug className="size-3.5 shrink-0" />
            <span>
              {activeCount > 0 ? `Connectors (${activeCount})` : "Connectors"}
            </span>
          </Button>
        }
      />

      <PopoverContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="start"
        sideOffset={8}
        className="no-scrollbar flex w-76 max-w-[calc(100vw-1.5rem)] flex-col gap-1.5 rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated/95 p-2 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.45)] backdrop-blur-xl ring-1 ring-foreground/4"
      >
        {visibleConnectors.length === 0 ? (
          <p className="px-3 py-2.5 text-xs text-gemini-text-muted">
            No MCP connectors connected yet.
          </p>
        ) : (
          <div className="no-scrollbar max-h-68 space-y-0.5 overflow-y-auto">
            {visibleConnectors.map((connector) => (
              <ConnectorPickerItem
                key={connector.id}
                connector={connector}
                active={activeIds.has(connector.id)}
                onToggle={handleToggleConnector}
              />
            ))}
          </div>
        )}

        <Separator className="bg-gemini-border/60" />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleOpenSettings}
          className="h-8 w-full justify-start gap-2 rounded-2xl px-2.5 text-xs font-medium text-gemini-accent hover:bg-gemini-surface-hover hover:text-gemini-accent"
        >
          <Settings2 className="size-3.5" />
          <span>Manage connectors</span>
        </Button>
      </PopoverContent>
    </Popover>
  );
});
