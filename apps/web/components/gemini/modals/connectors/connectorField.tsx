"use client";

import { useId, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Label } from "@repo/ui/label";
import { cn } from "@repo/ui/utils";
import { CONNECTOR_FIELD_STYLES } from "@/css/modals.styles";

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
    <div className={cn(CONNECTOR_FIELD_STYLES.root, className)}>
      <div className={CONNECTOR_FIELD_STYLES.header}>
        <Label htmlFor={inputId} className={CONNECTOR_FIELD_STYLES.label}>
          {label}
        </Label>
        {secret && onToggleReveal ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onToggleReveal}
            aria-label={revealed ? `Hide ${label}` : `Show ${label}`}
            className={CONNECTOR_FIELD_STYLES.revealBtn}
          >
            {revealed ? (
              <>
                <EyeOff className={CONNECTOR_FIELD_STYLES.revealIcon} />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Eye className={CONNECTOR_FIELD_STYLES.revealIcon} />
                <span>Show</span>
              </>
            )}
          </Button>
        ) : null}
      </div>

      <div className={CONNECTOR_FIELD_STYLES.inputRow}>
        <Input
          id={inputId}
          type={inputType}
          readOnly={readOnly}
          value={value}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={cn(
            CONNECTOR_FIELD_STYLES.input,
            readOnly && CONNECTOR_FIELD_STYLES.inputReadOnly,
            mono ? CONNECTOR_FIELD_STYLES.inputMono : CONNECTOR_FIELD_STYLES.inputSans,
          )}
        />
        {trailing}
      </div>

      {helpText ? (
        <p className={CONNECTOR_FIELD_STYLES.helpText}>
          {helpText}
        </p>
      ) : null}
    </div>
  );
}
