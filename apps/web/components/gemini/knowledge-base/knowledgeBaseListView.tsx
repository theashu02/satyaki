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
import { KNOWLEDGE_BASE_LIST_STYLES } from "@/css/knowledgeBase.styles";
import type { MockKnowledgeBase } from "./constants";
import { removeKnowledgeBase, useKnowledgeBases } from "./storage";

const CREATED_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : CREATED_DATE_FORMATTER.format(date);
}

const CREATE_LINK_CLASS = cn(
  buttonVariants({ variant: "ghost" }),
  KNOWLEDGE_BASE_LIST_STYLES.createLink,
);

const KnowledgeBaseCard = memo(function KnowledgeBaseCard({
  item,
  onDelete,
}: {
  item: MockKnowledgeBase;
  onDelete: (id: string) => void;
}) {
  const createdLabel = formatCreatedDate(item.createdAt);

  return (
    <Card className={KNOWLEDGE_BASE_LIST_STYLES.card}>
      <CardHeader className={KNOWLEDGE_BASE_LIST_STYLES.cardHeader}>
        <span className={KNOWLEDGE_BASE_LIST_STYLES.cardIconWrap}>
          <Notebook className={KNOWLEDGE_BASE_LIST_STYLES.cardIcon} strokeWidth={1.7} />
        </span>

        <CardAction className={KNOWLEDGE_BASE_LIST_STYLES.cardAction}>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onDelete(item.id)}
                  aria-label={`Delete ${item.name}`}
                  className={KNOWLEDGE_BASE_LIST_STYLES.deleteBtn}
                >
                  <Trash2 className={KNOWLEDGE_BASE_LIST_STYLES.deleteIcon} strokeWidth={1.8} />
                </Button>
              }
            />
            <TooltipContent side="top" sideOffset={6}>
              Delete
            </TooltipContent>
          </Tooltip>
        </CardAction>

        <CardTitle className={KNOWLEDGE_BASE_LIST_STYLES.cardTitle}>{item.name}</CardTitle>
      </CardHeader>

      <CardFooter className={KNOWLEDGE_BASE_LIST_STYLES.cardFooter}>
        <span className={KNOWLEDGE_BASE_LIST_STYLES.cardLabel}>Knowledge base</span>
        {createdLabel ? (
          <span className={KNOWLEDGE_BASE_LIST_STYLES.cardDate}>{createdLabel}</span>
        ) : null}
      </CardFooter>
    </Card>
  );
});

export function KnowledgeBaseListView() {
  const items = useKnowledgeBases();
  const handleDelete = useCallback((id: string) => removeKnowledgeBase(id), []);

  return (
    <div className={KNOWLEDGE_BASE_LIST_STYLES.root}>
      <div className={KNOWLEDGE_BASE_LIST_STYLES.inner}>
        <div className={KNOWLEDGE_BASE_LIST_STYLES.header}>
          <div className={KNOWLEDGE_BASE_LIST_STYLES.headerLead}>
            <span className={KNOWLEDGE_BASE_LIST_STYLES.headerIconWrap}>
              <Notebook className={KNOWLEDGE_BASE_LIST_STYLES.headerIcon} strokeWidth={1.7} />
            </span>

            <div className={KNOWLEDGE_BASE_LIST_STYLES.titleWrap}>
              <h1 className={KNOWLEDGE_BASE_LIST_STYLES.title}>Knowledge Base</h1>
              <p className={KNOWLEDGE_BASE_LIST_STYLES.count}>
                {items.length === 1 ? "1 knowledge base" : `${items.length} knowledge bases`}
              </p>
            </div>
          </div>

          <Link href={APP_ROUTES.knowledgeBaseCreate} className={CREATE_LINK_CLASS}>
            <Plus className={KNOWLEDGE_BASE_LIST_STYLES.plusIcon} strokeWidth={2.2} />
            <span>New</span>
          </Link>
        </div>

        {items.length === 0 ? (
          <Card className={KNOWLEDGE_BASE_LIST_STYLES.emptyCard}>
            <Notebook className={KNOWLEDGE_BASE_LIST_STYLES.emptyIcon} strokeWidth={1.6} />
            <CardTitle className={KNOWLEDGE_BASE_LIST_STYLES.emptyTitle}>
              No knowledge bases yet
            </CardTitle>
            <CardDescription className={KNOWLEDGE_BASE_LIST_STYLES.emptyDesc}>
              Create your first knowledge base to organize ideas or study from your sources.
            </CardDescription>
          </Card>
        ) : (
          <div className={KNOWLEDGE_BASE_LIST_STYLES.grid}>
            {items.map((item) => (
              <KnowledgeBaseCard key={item.id} item={item} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
