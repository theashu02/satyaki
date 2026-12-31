"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { Loader2, LogOut } from "lucide-react";
import { SIGN_OUT_BUTTON_STYLES } from "@/css/auth.styles";

interface SignOutButtonProps {
  className?: string;
}

export function SignOutButton({ className }: SignOutButtonProps) {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant="outline"
      size="sm"
      disabled={pending}
      className={cn(SIGN_OUT_BUTTON_STYLES.button, className)}
    >
      {pending ? (
        <Loader2 className={SIGN_OUT_BUTTON_STYLES.spinner} />
      ) : (
        <LogOut className={SIGN_OUT_BUTTON_STYLES.icon} />
      )}
      <span>{pending ? "Signing out…" : "Sign out"}</span>
    </Button>
  );
}
