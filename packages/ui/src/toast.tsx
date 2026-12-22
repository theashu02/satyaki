"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { Button } from "./button";
import { cn } from "./utils";

const toastVariants = cva(
  "animate-gemini-enter shadow-gemini-elevated flex w-max max-w-[min(92vw,440px)] items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm font-medium",
  {
    variants: {
      variant: {
        default: "border-gemini-border bg-gemini-surface-elevated text-gemini-text",
        info: "border-gemini-border bg-gemini-surface-elevated text-gemini-text",
        success: "border-gemini-border bg-gemini-surface-elevated text-gemini-text",
        warning: "border-gemini-border bg-gemini-surface-elevated text-gemini-text",
        destructive: "border-destructive/40 bg-gemini-surface-elevated text-destructive",
      },
      position: {
        "bottom-center": "fixed bottom-6 left-1/2 z-50 -translate-x-1/2",
        "bottom-right": "fixed right-6 bottom-6 z-50",
        "bottom-left": "fixed bottom-6 left-6 z-50",
        "top-center": "fixed top-6 left-1/2 z-50 -translate-x-1/2",
        "top-right": "fixed top-6 right-6 z-50",
        "top-left": "fixed top-6 left-6 z-50",
        inline: "relative",
      },
    },
    defaultVariants: {
      variant: "default",
      position: "bottom-center",
    },
  },
);

const VARIANT_ICONS = {
  info: { Icon: Info, className: "text-gemini-accent" },
  success: { Icon: CheckCircle2, className: "text-gemini-success" },
  warning: { Icon: AlertCircle, className: "text-gemini-warning" },
  destructive: { Icon: AlertCircle, className: "text-destructive" },
} as const;

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export type ToastVariant = NonNullable<VariantProps<typeof toastVariants>["variant"]>;
export type ToastPosition = NonNullable<VariantProps<typeof toastVariants>["position"]>;

export interface ToastProps
  extends Omit<React.ComponentProps<"div">, "title">, VariantProps<typeof toastVariants> {
  open?: boolean;
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode | null;
  action?: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  durationMs?: number;
  portal?: boolean;
}

export function Toast({
  open = true,
  variant = "default",
  position = "top-center",
  title,
  description,
  icon,
  action,
  onDismiss,
  dismissLabel = "Dismiss notification",
  durationMs,
  portal = true,
  className,
  children,
  role,
  "aria-live": ariaLive,
  onKeyDown,
  ...props
}: ToastProps) {
  const isClient = useIsClient();
  const onDismissRef = React.useRef(onDismiss);

  React.useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  React.useEffect(() => {
    if (!open || !durationMs || durationMs <= 0) return;
    const timer = window.setTimeout(() => {
      onDismissRef.current?.();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [open, durationMs]);

  if (!open) return null;

  const resolvedVariant: ToastVariant = variant ?? "default";
  const resolvedPosition: ToastPosition = position ?? "bottom-center";
  const isUrgent = resolvedVariant === "warning" || resolvedVariant === "destructive";
  const defaultIconMeta = resolvedVariant === "default" ? null : VARIANT_ICONS[resolvedVariant];

  const resolvedIcon =
    icon === null ? null : icon !== undefined ? (
      icon
    ) : defaultIconMeta ? (
      <defaultIconMeta.Icon
        aria-hidden="true"
        className={cn("size-4 shrink-0", defaultIconMeta.className)}
      />
    ) : null;

  const handleKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.key === "Escape" && onDismiss) {
      onDismiss();
    }
    onKeyDown?.(event);
  };

  const node = (
    <div
      data-slot="toast"
      data-variant={resolvedVariant}
      role={role ?? (isUrgent ? "alert" : "status")}
      aria-live={ariaLive ?? (isUrgent ? "assertive" : "polite")}
      onKeyDown={handleKeyDown}
      className={cn(
        toastVariants({ variant: resolvedVariant, position: resolvedPosition }),
        Boolean(title) && Boolean(description) && "items-start",
        className,
      )}
      {...props}
    >
      {resolvedIcon}
      <div className="min-w-0 flex-1 space-y-0.5 leading-snug font-normal">
        {title ? <div className="font-normal">{title}</div> : null}
        {description ? (
          <div className="text-gemini-text-muted text-xs">{description}</div>
        ) : null}
        {children}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
      {onDismiss ? (
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text ml-1 rounded-full"
        >
          <X aria-hidden="true" className="size-3.5" />
        </Button>
      ) : null}
    </div>
  );

  if (portal && resolvedPosition !== "inline" && isClient && typeof document !== "undefined") {
    return createPortal(node, document.body);
  }

  return node;
}

export { toastVariants };
