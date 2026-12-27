"use client";

import { memo, type FormEvent } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { KNOWLEDGE_BASE_NAME_FORM_STYLES } from "@/css/knowledgeBase.styles";

const NAME_PLACEHOLDER = "Project or idea";

export interface KnowledgeBaseNameFormProps {
  value: string;
  isSubmitting: boolean;
  onChange: (nextValue: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export const KnowledgeBaseNameForm = memo(function KnowledgeBaseNameForm({
  value,
  isSubmitting,
  onChange,
  onSubmit,
}: KnowledgeBaseNameFormProps) {
  const hasValue = value.trim().length > 0;
  const SubmitIcon = isSubmitting ? Loader2 : ArrowRight;

  // Measure only via CSS grid stacking so the input grows natively without JS width reads.
  const sizerText = value.length > 0 ? value : NAME_PLACEHOLDER;

  return (
    <form onSubmit={onSubmit} className={KNOWLEDGE_BASE_NAME_FORM_STYLES.form}>
      <div data-sizer={sizerText} className={KNOWLEDGE_BASE_NAME_FORM_STYLES.sizer}>
        <Input
          type="text"
          name="knowledgeBaseName"
          required
          autoFocus
          autoComplete="off"
          maxLength={120}
          disabled={isSubmitting}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={NAME_PLACEHOLDER}
          aria-label="Name of the knowledge base"
          className={KNOWLEDGE_BASE_NAME_FORM_STYLES.input}
        />
      </div>

      {hasValue ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="submit"
                size="icon"
                disabled={isSubmitting}
                aria-label="Create knowledge base"
                className={KNOWLEDGE_BASE_NAME_FORM_STYLES.submitBtn}
              >
                <SubmitIcon
                  className={
                    isSubmitting
                      ? KNOWLEDGE_BASE_NAME_FORM_STYLES.spinner
                      : KNOWLEDGE_BASE_NAME_FORM_STYLES.arrowIcon
                  }
                  strokeWidth={2}
                />
              </Button>
            }
          />
          <TooltipContent side="top" sideOffset={8}>
            Create knowledge base
          </TooltipContent>
        </Tooltip>
      ) : null}
    </form>
  );
});
