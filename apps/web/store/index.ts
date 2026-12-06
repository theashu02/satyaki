import { configureStore } from "@reduxjs/toolkit";
import arenaConfigReducer from "./arenaConfigSlice";
import arenaStreamReducer from "./arenaStreamSlice";

export function makeStore() {
  return configureStore({
    reducer: {
      arenaConfig: arenaConfigReducer,
      arenaStream: arenaStreamReducer,
    },
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
