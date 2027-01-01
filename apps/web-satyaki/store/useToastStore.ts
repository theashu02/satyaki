import { create } from "zustand";
import type { ToastPosition, ToastVariant } from "@repo/ui/toast";

interface ToastPayload {
  id: number;
  message: string;
  variant: ToastVariant;
  position: ToastPosition;
  durationMs: number;
}

export interface ToastOptions {
  variant?: ToastVariant;
  position?: ToastPosition;
  durationMs?: number;
}

interface ToastStoreState {
  current: ToastPayload | null;
  show: (message: string, options?: ToastOptions) => void;
  dismiss: () => void;
}

let nextToastId = 0;

export const useToastStore = create<ToastStoreState>()((set) => ({
  current: null,
  show: (message, options) =>
    set({
      current: {
        id: ++nextToastId,
        message,
        variant: options?.variant ?? "default",
        position: options?.position ?? "top-center",
        durationMs: options?.durationMs ?? 2600,
      },
    }),
  dismiss: () => set({ current: null }),
}));

export function showToast(message: string, options?: ToastOptions) {
  useToastStore.getState().show(message, options);
}
