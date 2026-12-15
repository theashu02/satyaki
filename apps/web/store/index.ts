import { combineReducers, configureStore } from "@reduxjs/toolkit";
import chatStreamReducer from "./slices/chatStreamSlice";
import composerReducer from "./slices/composerSlice";
import conversationsReducer from "./slices/conversations";
import pdfWorkspaceReducer from "./slices/pdfWorkspaceSlice";
import workspaceUiReducer from "./slices/workspaceUiSlice";
import {
  createWorkspaceRuntime,
  type WorkspaceRuntime,
} from "./workspaceRuntime";

const storeRuntimes = new WeakMap<object, WorkspaceRuntime>();

export const rootReducer = combineReducers({
  workspaceUi: workspaceUiReducer,
  pdfWorkspace: pdfWorkspaceReducer,
  composer: composerReducer,
  conversations: conversationsReducer,
  chatStream: chatStreamReducer,
});

export function makeStore() {
  const runtime = createWorkspaceRuntime();

  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        thunk: {
          extraArgument: runtime,
        },
      }),
  });

  storeRuntimes.set(store, runtime);
  return store;
}

export function disposeStoreResources(store: object): void {
  storeRuntimes.get(store)?.dispose();
}

export function registerStoreAbortHandler(
  store: object,
  handler: () => void,
): () => void {
  return (
    storeRuntimes.get(store)?.registerExternalAbort(handler) ?? (() => {})
  );
}

export {
  chatStreamReducer,
  composerReducer,
  conversationsReducer,
  pdfWorkspaceReducer,
  workspaceUiReducer,
};

export * from "./slices/chatStreamSlice";
export * from "./slices/composerSlice";
export * from "./slices/conversations";
export * from "./slices/pdfWorkspaceSlice";
export * from "./slices/workspaceUiSlice";
export * from "./thunks";
export * from "./selectors/index";

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
