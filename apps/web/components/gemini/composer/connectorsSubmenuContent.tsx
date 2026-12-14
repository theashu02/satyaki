"use client";

import { memo, useCallback, useMemo } from "react";
import { Plug, Settings2 } from "lucide-react";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSubContent,
} from "@repo/ui/dropdown-menu";
import { resolveActiveConnectorIds } from "@/hooks/chat/helpers";
import { useConnectorsListQuery } from "@/hooks/queries/connectors";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  disableConnectorId,
  enableConnectorId,
} from "@/store/slices/composerSlice";
import { setSettingsTab } from "@/store/slices/workspaceUiSlice";
import { ConnectorPickerItem } from "./connectorPickerItem";

const SUBMENU_SURFACE_CLASS =
  "no-scrollbar w-72 max-w-[calc(100vw-2rem)] rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated/95 p-2 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.45)] backdrop-blur-xl ring-1 ring-foreground/4";

export const ConnectorsSubmenuContent = memo(
  function ConnectorsSubmenuContent() {
    const dispatch = useAppDispatch();
    const enabledConnectorIds = useAppSelector(
      (state) => state.composer.enabledConnectorIds,
    );
    const excludedConnectorIds = useAppSelector(
      (state) => state.composer.excludedConnectorIds,
    );
    const { data: connectors = [], isLoading } = useConnectorsListQuery();

    const activeSet = useMemo(
      () =>
        new Set(
          resolveActiveConnectorIds(
            connectors,
            excludedConnectorIds,
            enabledConnectorIds,
          ),
        ),
      [connectors, enabledConnectorIds, excludedConnectorIds],
    );

    const handleToggle = useCallback(
      (connectorId: string, nextActive: boolean) => {
        if (nextActive) {
          dispatch(enableConnectorId(connectorId));
        } else {
          dispatch(disableConnectorId(connectorId));
        }
      },
      [dispatch],
    );

    const handleManageConnectors = useCallback(() => {
      dispatch(setSettingsTab("apps"));
    }, [dispatch]);

    return (
      <DropdownMenuSubContent sideOffset={6} className={SUBMENU_SURFACE_CLASS}>
        <DropdownMenuGroup>
          <div className="flex items-center justify-between gap-2 px-2.5 py-1">
            <DropdownMenuLabel className="p-0 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
              MCP Connectors
            </DropdownMenuLabel>
            {activeSet.size > 0 ? (
              <span className="rounded-full bg-gemini-accent/15 px-2 py-0.5 text-[10px] font-medium text-gemini-accent">
                {activeSet.size} active
              </span>
            ) : null}
          </div>

          {isLoading ? (
            <div className="space-y-1.5 px-1 py-1.5" aria-hidden="true">
              <div className="h-10 rounded-2xl bg-gemini-surface-hover/80 animate-pulse motion-reduce:animate-none" />
              <div className="h-10 rounded-2xl bg-gemini-surface-hover/60 animate-pulse motion-reduce:animate-none" />
            </div>
          ) : connectors.length === 0 ? (
            <div className="px-2.5 py-3 text-center">
              <Plug className="mx-auto mb-1.5 size-4 text-gemini-text-subtle" />
              <p className="text-xs font-medium text-gemini-text">
                No connectors added
              </p>
              <p className="mt-0.5 text-[11px] text-gemini-text-subtle">
                Connect databases, docs, or code tools in Settings.
              </p>
            </div>
          ) : (
            <div className="no-scrollbar max-h-64 space-y-0.5 overflow-y-auto py-0.5">
              {connectors.map((connector) => (
                <ConnectorPickerItem
                  key={connector.id}
                  connector={connector}
                  active={activeSet.has(connector.id)}
                  onToggle={handleToggle}
                />
              ))}
            </div>
          )}
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1.5 bg-gemini-border/70" />

        <DropdownMenuItem
          onClick={handleManageConnectors}
          className="gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
        >
          <Settings2 className="size-3.5 text-gemini-text-muted" />
          <span>Manage connectors</span>
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    );
  },
);
