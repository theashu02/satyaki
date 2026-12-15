"use client";

import { useId, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Label } from "@repo/ui/label";
import { cn } from "@repo/ui/utils";

interface ConnectorFieldProps {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  mono?: boolean;
  secret?: boolean;
  revealed?: boolean;
  onToggleReveal?: () => void;
  helpText?: string;
  trailing?: ReactNode;
  ariaLabel?: string;
  className?: string;
}

export function ConnectorField({
  label,
  value,
  onChange,
  placeholder,
  readOnly = false,
  mono = false,
  secret = false,
  revealed = false,
  onToggleReveal,
  helpText,
  trailing,
  ariaLabel,
  className,
}: ConnectorFieldProps) {
  const inputId = useId();
  const inputType = secret && !revealed ? "password" : "text";

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={inputId} className="text-gemini-text-muted">
          {label}
        </Label>
        {secret && onToggleReveal ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onToggleReveal}
            aria-label={revealed ? `Hide ${label}` : `Show ${label}`}
            className="h-5 gap-1 rounded-md px-1.5 text-[11px] text-gemini-text-subtle hover:text-gemini-text"
          >
            {revealed ? (
              <>
                <EyeOff className="size-3" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Eye className="size-3" />
                <span>Show</span>
              </>
            )}
          </Button>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5">
        <Input
          id={inputId}
          type={inputType}
          readOnly={readOnly}
          value={value}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={cn(
            "h-9 rounded-xl border-gemini-border bg-gemini-bg text-gemini-text placeholder:text-gemini-text-subtle focus-visible:border-gemini-accent focus-visible:ring-0",
            readOnly && "bg-gemini-bg/70 text-gemini-text-muted",
            mono ? "font-mono text-xs" : "text-sm",
          )}
        />
        {trailing}
      </div>

      {helpText ? (
        <p className="text-[11px] leading-relaxed text-gemini-text-subtle">
          {helpText}
        </p>
      ) : null}
    </div>
  );
}
