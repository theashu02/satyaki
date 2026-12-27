"use client";

import { memo } from "react";
import Link from "next/link";
import { Notebook, Plus, Trash2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { APP_ROUTES } from "@/common";
import { KNOWLEDGE_BASE_LIST_STYLES } from "@/css/knowledgeBase.styles";
import type { MockKnowledgeBase } from "./constants";
import { removeKnowledgeBase, useKnowledgeBases } from "./storage";

const s = KNOWLEDGE_BASE_LIST_STYLES;

const CREATED_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : CREATED_DATE_FORMATTER.format(date);
}

const KnowledgeBaseCard = memo(function KnowledgeBaseCard({
  item,
  onDelete,
}: {
  item: MockKnowledgeBase;
  onDelete: (id: string) => void;
}) {
  const createdLabel = formatCreatedDate(item.createdAt);

  return (
    <Card className={s.card}>
      <CardHeader className={s.cardHeader}>
        {/* <span className={s.cardIconWrap}> */}
          <Notebook className={s.cardIcon} strokeWidth={1.7} />
        {/* </span> */}

        <div className={s.cardBody}>
          <CardTitle className={s.cardTitle}>{item.name}</CardTitle>
          <CardDescription className={s.cardMeta}>
            {createdLabel || "Knowledge base"}
          </CardDescription>
        </div>

        <CardAction className={s.cardAction}>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  onClick={() => onDelete(item.id)}
                  className={s.deleteBtn}
                >
                  <Trash2 className={s.deleteIcon} strokeWidth={1.8} />
                </Button>
              }
            />
            <TooltipContent side="top" sideOffset={6}>
              Delete
            </TooltipContent>
          </Tooltip>
        </CardAction>
      </CardHeader>
    </Card>
  );
});

export function KnowledgeBaseListView() {
  const items = useKnowledgeBases();
  const countLabel = items.length === 1 ? "1 knowledge base" : `${items.length} knowledge bases`;

  return (
    <section className={s.root}>
      <header className={s.header}>
        <Notebook className={s.headerIcon} strokeWidth={1.7} />

        <div className={s.titleWrap}>
          <h1 className={s.title}>Knowledge Base</h1>
          <p className={s.count}>{countLabel}</p>
        </div>

        <Link href={APP_ROUTES.knowledgeBaseCreate} className={s.createLink}>
          <Plus className={s.plusIcon} strokeWidth={1.5} />
          New
        </Link>
      </header>

      {items.length === 0 ? (
        <Card className={s.emptyCard}>
          <Notebook className={s.emptyIcon} strokeWidth={1.6} />
          <CardTitle className={s.emptyTitle}>No knowledge bases yet</CardTitle>
          <CardDescription className={s.emptyDesc}>
            Create your first knowledge base to organize ideas or study from your sources.
          </CardDescription>
        </Card>
      ) : (
        <div className={s.grid}>
          {items.map((item) => (
            <KnowledgeBaseCard key={item.id} item={item} onDelete={removeKnowledgeBase} />
          ))}
        </div>
      )}
    </section>
  );
}
