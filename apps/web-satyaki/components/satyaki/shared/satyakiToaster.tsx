"use client";

import { Toast } from "@repo/ui/toast";
import { useToastStore } from "@/store/useToastStore";

export function SatyakiToaster() {
  const current = useToastStore((state) => state.current);
  const dismiss = useToastStore((state) => state.dismiss);

  if (!current) return null;

  return (
    <Toast
      key={current.id}
      open
      variant={current.variant}
      position={current.position}
      durationMs={current.durationMs}
      onDismiss={dismiss}
    >
      {current.message}
    </Toast>
  );
}
