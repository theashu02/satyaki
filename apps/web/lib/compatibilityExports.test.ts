import { describe, expect, test } from "bun:test";

// Centralized domain barrels must re-export live bindings from their canonical
// modules without diverging or creating duplicate copies.
const barrelPairs: Array<[string, string[]]> = [
  [
    "../common",
    ["../common/config", "../common/utils"],
  ],
  [
    "../hooks",
    [
      "../common/hooks",
      "../hooks/chat",
      "../hooks/images",
      "../hooks/speech",
      "../hooks/workspace",
    ],
  ],
  [
    "../hooks/queries",
    [
      "../hooks/queries/keys",
      "../hooks/queries/chat",
      "../hooks/queries/connectors",
      "../hooks/queries/documents",
      "../hooks/queries/health",
      "../hooks/queries/images",
    ],
  ],
  [
    "../components/gemini/composer",
    [
      "../components/gemini/composer/promptComposer",
      "../components/gemini/composer/composerChipsBar",
      "../components/gemini/composer/composerToolChip",
      "../components/gemini/composer/composerToolControls",
      "../components/gemini/composer/modelPickerMenu",
      "../components/gemini/composer/pickerOptionItem",
      "../components/gemini/composer/uploadToolsMenu",
      "../components/gemini/composer/mentionsPopover",
    ],
  ],
  [
    "../components/gemini/knowledge-base",
    [
      "../components/gemini/knowledge-base/constants",
      "../components/gemini/knowledge-base/knowledgeBaseModeCard",
      "../components/gemini/knowledge-base/knowledgeBaseNameForm",
      "../components/gemini/knowledge-base/knowledgeBaseCreateView",
      "../components/gemini/knowledge-base/knowledgeBaseListView",
      "../components/gemini/knowledge-base/storage",
    ],
  ],
  [
    "../components/gemini/modals/connectors",
    [
      "../components/gemini/modals/connectors/connectorListRow",
      "../components/gemini/modals/connectors/connectorSection",
      "../components/gemini/modals/connectors/connectorSetupForm",
      "../components/gemini/modals/connectors/mcpConnectorsPanel",
    ],
  ],
  [
    "../components/images/shaders",
    [
      "../components/images/shaders/lumaVeil",
      "../components/images/shaders/endCard",
    ],
  ],
];

const storeCanonicalModules = [
  "../store/slices/chatStreamSlice",
  "../store/slices/composerSlice",
  "../store/slices/conversations",
  "../store/slices/pdfWorkspaceSlice",
  "../store/slices/workspaceUiSlice",
  "../store/thunks",
  "../store/selectors/index",
];

describe("centralized domain barrels", () => {
  for (const [barrelPath, canonicalPaths] of barrelPairs) {
    test(`${barrelPath} shares exact runtime exports with its canonical modules`, async () => {
      const barrel: Record<string, unknown> = await import(barrelPath);
      const canonical: Record<string, unknown> = Object.assign(
        {},
        ...(await Promise.all(canonicalPaths.map((p) => import(p)))),
      );

      expect(Object.keys(canonical).length).toBeGreaterThan(0);
      for (const [name, value] of Object.entries(canonical)) {
        if (name === "default") continue;
        expect(barrel).toHaveProperty(name);
        expect(barrel[name]).toBe(value);
      }
    });
  }

  test("../store shares all canonical slice reducers, actions, thunks, and selectors", async () => {
    const storeBarrel = await import("../store");
    const canonical: Record<string, unknown> = Object.assign(
      {},
      ...(await Promise.all(storeCanonicalModules.map((p) => import(p)))),
    );

    for (const [name, value] of Object.entries(canonical)) {
      if (name === "default") continue;
      expect(storeBarrel).toHaveProperty(name);
      expect((storeBarrel as Record<string, unknown>)[name]).toBe(value);
    }

    const [chatMod, composerMod, convMod, pdfMod, uiMod] = await Promise.all([
      import("../store/slices/chatStreamSlice"),
      import("../store/slices/composerSlice"),
      import("../store/slices/conversations"),
      import("../store/slices/pdfWorkspaceSlice"),
      import("../store/slices/workspaceUiSlice"),
    ]);

    expect(storeBarrel.chatStreamReducer).toBe(chatMod.default);
    expect(storeBarrel.composerReducer).toBe(composerMod.default);
    expect(storeBarrel.conversationsReducer).toBe(convMod.default);
    expect(storeBarrel.pdfWorkspaceReducer).toBe(pdfMod.default);
    expect(storeBarrel.workspaceUiReducer).toBe(uiMod.default);
  });
});
