"use client";

import { memo, useCallback } from "react";
import Link from "next/link";
import { Notebook, Plus, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common";
import {
  KNOWLEDGE_BASE_MODES,
  type KnowledgeBaseMode,
  type MockKnowledgeBase,
} from "./constants";
import { MODE_ICONS } from "./knowledgeBaseModeCard";
import { removeKnowledgeBase, useKnowledgeBases } from "./storage";

const MODE_BY_ID = new Map(KNOWLEDGE_BASE_MODES.map((mode) => [mode.id, mode]));

const CREATED_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : CREATED_DATE_FORMATTER.format(date);
}

function getModeTitle(mode: KnowledgeBaseMode): string {
  return MODE_BY_ID.get(mode)?.title ?? "Knowledge base";
}

function getModeDescription(mode: KnowledgeBaseMode): string {
  return MODE_BY_ID.get(mode)?.description ?? "";
}

const CREATE_LINK_CLASS = cn(
  buttonVariants({ variant: "ghost" }),
  "h-9 gap-1.5 rounded-full border-0 bg-gemini-kb-accent-btn px-4 text-[13.5px] font-medium text-gemini-kb-accent-btn-fg shadow-none transition-[background-color,opacity] duration-150 hover:bg-gemini-kb-accent-btn/90 hover:text-gemini-kb-accent-btn-fg",
);

const KnowledgeBaseCard = memo(function KnowledgeBaseCard({
  item,
  onDelete,
}: {
  item: MockKnowledgeBase;
  onDelete: (id: string) => void;
}) {
  const ModeIcon = MODE_ICONS[item.mode];
  const createdLabel = formatCreatedDate(item.createdAt);

  return (
    <Card className="group min-h-34.5 justify-between gap-3 rounded-[16px] bg-gemini-kb-card py-3.5 text-left ring-0 transition-colors duration-200 hover:bg-gemini-kb-card-hover">
      <CardHeader className="gap-2 px-3.5">
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-full",
            item.mode === "study"
              ? "bg-gemini-kb-card-selected text-gemini-text"
              : "bg-gemini-kb-surface text-gemini-text-muted",
          )}
        >
          <ModeIcon className="size-4.5" strokeWidth={1.7} />
        </span>

        <CardAction className="row-span-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onDelete(item.id)}
                  aria-label={`Delete ${item.name}`}
                  className="size-7 rounded-full text-gemini-kb-muted opacity-100 transition-[background-color,color,opacity] duration-150 hover:bg-gemini-kb-surface hover:text-gemini-text focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.8} />
                </Button>
              }
            />
            <TooltipContent side="top" sideOffset={6}>
              Delete
            </TooltipContent>
          </Tooltip>
        </CardAction>

        <CardTitle className="col-span-2 truncate text-[17px] leading-6 font-normal text-gemini-text">
          {item.name}
        </CardTitle>
        <CardDescription className="col-span-2 line-clamp-2 text-[13px] leading-4.25 text-gemini-kb-muted">
          {getModeDescription(item.mode)}
        </CardDescription>
      </CardHeader>

      <CardFooter className="justify-between gap-2 px-3.5 pt-0.5 text-[11px] text-gemini-kb-muted">
        <span className="truncate">{getModeTitle(item.mode)}</span>
        {createdLabel ? <span className="shrink-0">{createdLabel}</span> : null}
      </CardFooter>
    </Card>
  );
});

export function KnowledgeBaseListView() {
  const items = useKnowledgeBases();

  const handleDelete = useCallback((id: string) => {
    removeKnowledgeBase(id);
  }, []);

  return (
    <div className="gemini-scrollbar relative flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-gemini-bg px-7 pt-2 pb-14 dark:bg-transparent min-[960px]:pt-3">
      <div className="w-full max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="flex size-10 shrink-0 items-center justify-center text-gemini-text"
            >
              <Notebook className="size-10" strokeWidth={1.7} />
            </span>

            <div className="min-w-0">
              <h1 className="m-0 p-0 text-2xl leading-tight font-medium tracking-normal text-gemini-text">
                Knowledge Base
              </h1>
              <p className="mt-0.5 text-[13px] leading-4.25 text-gemini-kb-muted">
                {items.length === 1
                  ? "1 knowledge base"
                  : `${items.length} knowledge bases`}
              </p>
            </div>
          </div>

          <Link href={APP_ROUTES.knowledgeBaseCreate} className={CREATE_LINK_CLASS}>
            <Plus className="size-4" strokeWidth={2.2} />
            <span>New</span>
          </Link>
        </div>

        {items.length === 0 ? (
          <Card className="mt-10 gap-3 rounded-[16px] bg-gemini-kb-card p-6 text-left ring-0">
            <CardTitle className="text-[17px] leading-6 font-normal text-gemini-text">
              No knowledge bases yet
            </CardTitle>
            <CardDescription className="text-[13px] leading-4.25 text-gemini-kb-muted">
              Create your first knowledge base to organize ideas or study from
              your sources.
            </CardDescription>
            <CardFooter className="p-0 pt-2">
              <Link
                href={APP_ROUTES.knowledgeBaseCreate}
                className={CREATE_LINK_CLASS}
              >
                <Plus className="size-4" strokeWidth={2.2} />
                <span>Create knowledge base</span>
              </Link>
            </CardFooter>
          </Card>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 min-[960px]:grid-cols-3">
            {items.map((item) => (
              <KnowledgeBaseCard
                key={item.id}
                item={item}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
