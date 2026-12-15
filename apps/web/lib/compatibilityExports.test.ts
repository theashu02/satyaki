import { describe, expect, test } from "bun:test";

// Legacy entry points must share implementations, reducers, and resource registries
// with the modules used by the app, rather than quietly becoming separate copies.
const modulePairs: Array<[string, string[]]> = [
  ...[
    "useAutoResizeTextarea",
    "useClipboardCopy",
    "useDismissable",
    "useHorizontalSwipe",
    "usePrefersReducedMotion",
    "useResizablePanelWidth",
    "useTransientState",
  ].map((name): [string, string[]] => [
    `../hooks/${name}`,
    [`../common/hooks/${name}`],
  ]),
  ...[
    ["images", "useCarouselMomentum"],
    ["images", "useGeneratedImageActions"],
    ["speech", "useSpeechDictation"],
    ["speech", "useSpeechSynthesis"],
    ["workspace", "useComposerStatus"],
    ["workspace", "useWorkspacePersistence"],
    ["workspace", "useWorkspaceShortcuts"],
    ["chat", "useChatStream"],
  ].map(([folder, name]): [string, string[]] => [
    `../hooks/${name}`,
    [`../hooks/${folder}/${name}`],
  ]),
  [
    "../hooks/chatStreamHelpers",
    ["../hooks/chat/attachments", "../hooks/chat/helpers"],
  ],
  ...[
    ["asyncUtils", "async"],
    ["canvasContent", "canvas"],
    ["download", "download"],
    ["textTransform", "text"],
    ["workspaceStorage", "storage"],
  ].map(([legacy, canonical]): [string, string[]] => [
    `./gemini/${legacy}`,
    [`../common/utils/${canonical}`],
  ]),
  ["./gemini/models", ["../common/config/models"]],
  ["./gemini/sidePanelSizing", ["../common/config/sidePanel"]],
  [
    "./gemini/constants",
    [
      "../common/config/apps",
      "../common/config/demoConversations",
      "../common/config/gems",
      "../common/config/models",
      "../common/config/tools",
    ],
  ],
  ["./routes", ["../common/config/routes"]],
  ["./query-client", ["../common/config/queryClient"]],
  ...["chatStream", "composer", "pdfWorkspace", "workspaceUi"].map(
    (name): [string, string[]] => [
      `../store/${name}Slice`,
      [`../store/slices/${name}Slice`],
    ],
  ),
  ["../store/conversationsSlice", ["../store/slices/conversations"]],
  ["../store/workspaceThunks", ["../store/thunks"]],
  [
    "../components/gemini/promptComposer",
    ["../components/gemini/composer/promptComposer"],
  ],
  ...["connectorSetupForm", "connectorListRow", "mcpConnectorsPanel"].map(
    (name): [string, string[]] => [
      `../components/gemini/modals/${name}`,
      [`../components/gemini/modals/connectors/${name}`],
    ],
  ),
  [
    "../components/images/lumaVeilLoader",
    ["../components/images/shaders/lumaVeil/lumaVeilLoader"],
  ],
  [
    "../components/images/endCardShaderEngine",
    ["../components/images/shaders/endCard"],
  ],
];

describe("compatibility exports", () => {
  for (const [legacyPath, canonicalPaths] of modulePairs) {
    test(`${legacyPath} shares its canonical runtime exports`, async () => {
      const legacy: Record<string, unknown> = await import(legacyPath);
      const canonical: Record<string, unknown> = Object.assign(
        {},
        ...(await Promise.all(canonicalPaths.map((path) => import(path)))),
      );

      expect(Object.keys(legacy).length).toBeGreaterThan(0);
      for (const [name, value] of Object.entries(legacy)) {
        expect(canonical).toHaveProperty(name);
        expect(value).toBe(canonical[name]);
      }
    });
  }
});
