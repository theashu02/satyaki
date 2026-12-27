import { expect, mock } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { McpConnectionPublic, McpConnectorCatalogItem } from "@satyaki/types";
import type { CreateConnectorPayload, ConnectorsCatalogResponse } from "@/lib/api";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const item: McpConnectorCatalogItem = {
  providerId: "notion",
  name: "Notion",
  description: "Documents",
  category: "productivity",
  defaultTransport: "http",
  supportedAuthModes: ["oauth"],
  presets: [
    {
      id: "notion-oauth",
      label: "Notion",
      description: "OAuth",
      authMode: "oauth",
      transport: "http",
      url: "https://example.com/mcp",
    },
  ],
};
const connector = {
  id: "notion-id",
  providerId: "notion",
  authMode: "oauth",
  status: "requires_auth",
} as McpConnectionPublic;
const meta: ConnectorsCatalogResponse = {
  catalog: [item],
  oauthCallbackUrl: "https://example.com/callback",
  preconfiguredOAuthProviders: [],
};
let catalogData: ConnectorsCatalogResponse | undefined = meta;
let connectorsData: McpConnectionPublic[] | undefined = [];
let catalogPending = false;
let connectorsPending = false;
let catalogError: Error | null = null;
const creation = deferred<McpConnectionPublic>();
const authorization = deferred<{ ok: boolean }>();
const opened = deferred<void>();
const create = mock((_payload: CreateConnectorPayload) => creation.promise);
const authorize = mock((_id: string, _signal: AbortSignal) => {
  opened.resolve();
  return authorization.promise;
});
const refetchCatalog = mock(async () => {});
const refetchConnectors = mock(async () => {});
const dispatch = mock(() => {});

mock.module("@/hooks/queries", () => ({
  useConnectorsCatalogMetaQuery: () => ({
    data: catalogData,
    isPending: catalogPending,
    error: catalogError,
    refetch: refetchCatalog,
  }),
  useConnectorsListQuery: () => ({
    data: connectorsData,
    isPending: connectorsPending,
    error: null,
    refetch: refetchConnectors,
  }),
  useCreateConnectorMutation: () => ({ mutateAsync: create, isPending: false }),
  useUpdateConnectorMutation: () => ({}),
  useRefreshConnectorMutation: () => ({}),
  useDeleteConnectorMutation: () => ({}),
  authorizeConnectorInPopup: authorize,
}));
mock.module("@/store/hooks", () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: () => null,
}));
mock.module("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

const { useMcpConnectorsController } = await import("./useMcpConnectorsController");
const { PluginDetailRoute } = await import("@/components/gemini/routes/pluginDetailRoute");
let controller!: ReturnType<typeof useMcpConnectorsController>;
function Probe() {
  controller = useMcpConnectorsController();
  return null;
}
function renderController() {
  renderToStaticMarkup(createElement(Probe));
}
function renderDetail() {
  return renderToStaticMarkup(createElement(PluginDetailRoute, { pluginId: "notion" }));
}

switch (process.argv[2]) {
  case "catalog pending with cached connectors": {
    catalogData = undefined;
    catalogPending = true;
    connectorsData = [connector];
    renderController();
    expect(controller.isLoading).toBe(true);
    const html = renderDetail();
    expect(html).toContain('aria-label="Loading plugin"');
    expect(html).not.toContain("Plugin not found");
    break;
  }
  case "connectors pending with cached catalog": {
    connectorsData = undefined;
    connectorsPending = true;
    renderController();
    expect(controller.isLoading).toBe(true);
    expect(renderDetail()).toContain('aria-label="Loading plugin"');
    break;
  }
  case "catalog failure renders retry instead of not found": {
    catalogData = undefined;
    catalogError = new Error("Service unavailable");
    renderController();
    expect(controller.loadError).toBe(catalogError);
    const html = renderDetail();
    expect(html).toContain("Unable to load plugins");
    expect(html).toContain("Retry");
    expect(html).not.toContain("Plugin not found");
    controller.retryLoading();
    expect(refetchCatalog).toHaveBeenCalledTimes(1);
    expect(refetchConnectors).toHaveBeenCalledTimes(1);
    break;
  }
  case "cached catalog survives a background failure": {
    catalogError = new Error("Service unavailable");
    renderController();
    expect(controller.loadError).toBeNull();
    expect(controller.isLoading).toBe(false);
    break;
  }
  case "overlapping OAuth creation and reauthorization": {
    renderController();
    const first = controller.handleDirectOAuthConnect(item);
    const second = controller.handleDirectOAuthConnect({ ...item, providerId: "linear" });
    const duplicate = controller.handleDirectOAuthConnect(item);
    const reauthorize = controller.handleOAuthConnect("existing-id");
    const fromForm = controller.handleCreateConnector({
      catalogItem: item,
      preset: item.presets[0]!,
      name: "Notion",
      url: "https://example.com/mcp",
      command: "",
      args: "",
      token: "",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthScopes: "",
      headers: "",
      env: {},
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(authorize).not.toHaveBeenCalled();
    await Promise.all([second, duplicate, reauthorize, fromForm]);
    creation.resolve(connector);
    await opened.promise;
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(authorize.mock.calls[0]?.[1].aborted).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
    authorization.resolve({ ok: true });
    await first;
    expect(dispatch).toHaveBeenCalledTimes(1);
    await controller.handleOAuthConnect("next-id");
    expect(authorize).toHaveBeenCalledTimes(2);
    break;
  }
  case "OAuth failure releases the flow": {
    renderController();
    const first = controller.handleDirectOAuthConnect(item);
    creation.reject(new Error("Create failed"));
    await first;
    authorization.resolve({ ok: true });
    await controller.handleOAuthConnect("retry-id");
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledTimes(1);
    break;
  }
  case "cancelled OAuth does not enable the connector": {
    renderController();
    creation.resolve(connector);
    authorization.resolve({ ok: false });
    await controller.handleDirectOAuthConnect(item);
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
    break;
  }
  default:
    throw new Error("Unknown controller regression scenario");
}

console.log("Scenario passed");
