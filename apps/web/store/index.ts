import { combineReducers, configureStore } from "@reduxjs/toolkit";
import arenaConfigReducer from "./arenaConfigSlice";
import arenaStreamReducer from "./arenaStreamSlice";
import composerReducer from "./composerSlice";
import conversationsReducer from "./conversationsSlice";
import {
  createWorkspaceRuntime,
  type WorkspaceRuntime,
} from "./workspaceRuntime";
import workspaceUiReducer from "./workspaceUiSlice";

const storeRuntimes = new WeakMap<object, WorkspaceRuntime>();

export const rootReducer = combineReducers({
  workspaceUi: workspaceUiReducer,
  composer: composerReducer,
  conversations: conversationsReducer,
  arenaConfig: arenaConfigReducer,
  arenaStream: arenaStreamReducer,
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

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
