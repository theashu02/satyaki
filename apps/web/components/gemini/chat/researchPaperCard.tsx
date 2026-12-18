"use client";

import { memo, useState } from "react";
import {
  BookOpenCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  Users,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import type { ResearchPaperItem } from "@satyaki/types";
import {
  cleanReadableText,
  formatResearchPaperAuthors,
  formatResearchPaperIdBadge,
  formatResearchPaperScore,
  parseSourceUrlMeta,
  safeWebHref,
} from "@/common";
import { SourceFaviconAvatar } from "./webSearchSourceCard";

const ABSTRACT_COLLAPSE_THRESHOLD = 190;

function resolveArxivPdfHref(paper: ResearchPaperItem): string | undefined {
  const arxivId =
    paper.ids?.arxiv?.[0]?.trim() ||
    (paper.primaryId.toLowerCase().startsWith("arxiv:")
      ? paper.primaryId.slice(6).trim()
      : "");
  if (!arxivId) return undefined;
  return safeWebHref(`https://arxiv.org/pdf/${encodeURI(arxivId)}`);
}

function resolveSecondaryDoiHref(
  paper: ResearchPaperItem,
  primaryHref?: string,
): string | undefined {
  const doi = paper.ids?.doi?.[0]?.trim();
  if (!doi) return undefined;
  const href = safeWebHref(`https://doi.org/${encodeURI(doi)}`);
  if (!href || href === primaryHref) return undefined;
  return href;
}

export const ResearchPaperItemCard = memo(function ResearchPaperItemCard({
  paper,
  index,
}: {
  paper: ResearchPaperItem;
  index: number;
}) {
  const [abstractExpanded, setAbstractExpanded] = useState(false);

  const { href, host, faviconUrl } = parseSourceUrlMeta(paper.url);
  const title = cleanReadableText(paper.title) || paper.primaryId || host;
  const idBadge = formatResearchPaperIdBadge(paper.primaryId);
  const scoreLabel = formatResearchPaperScore(paper.score);
  const authorsText = formatResearchPaperAuthors(paper.authors, 3);
  const cleanedAbstract = paper.abstract
    ? cleanReadableText(paper.abstract)
    : "";
  const canToggleAbstract =
    cleanedAbstract.length > ABSTRACT_COLLAPSE_THRESHOLD;
  const publishedDate = paper.createdDate ?? paper.updateDate;
  const arxivPdfHref = paper.fullTextLicensed
    ? resolveArxivPdfHref(paper)
    : undefined;
  const secondaryDoiHref = resolveSecondaryDoiHref(paper, href);

  return (
    <li
      value={index + 1}
      className="rounded-xl border border-gemini-border/55 bg-gemini-surface/35 px-3 py-2.5 transition-colors duration-150 hover:border-gemini-border hover:bg-gemini-surface-hover/45 motion-reduce:transition-none"
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gemini-text-muted">
        <SourceFaviconAvatar
          faviconUrl={faviconUrl}
          className="size-4"
          iconClassName="size-2.5"
        />

        <Badge
          variant="secondary"
          className="h-4.5 rounded-md border-0 bg-gemini-surface px-1.5 font-mono text-[10.5px] font-medium text-gemini-text"
        >
          {idBadge}
        </Badge>

        {scoreLabel ? (
          <Badge
            variant="secondary"
            className="h-4.5 rounded-md border-0 bg-gemini-accent/12 px-1.5 text-[10px] font-medium tabular-nums text-gemini-accent"
          >
            {scoreLabel}
          </Badge>
        ) : null}

        {paper.fullTextLicensed ? (
          <span
            title="Full text licensed"
            className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-gemini-brand-green"
          >
            <BookOpenCheck className="size-3 shrink-0" aria-hidden="true" />
            <span>Open</span>
          </span>
        ) : null}

        {publishedDate ? (
          <span className="ml-auto shrink-0 tabular-nums text-[10.5px] text-gemini-text-subtle">
            {publishedDate}
          </span>
        ) : null}
      </div>

      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="group mt-1.5 flex items-start justify-between gap-1.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text transition-colors duration-150 group-hover:text-gemini-accent motion-reduce:transition-none">
            {title}
          </span>
          <ExternalLink
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0 text-gemini-text-subtle opacity-70 transition-opacity duration-150 group-hover:text-gemini-accent group-hover:opacity-100 motion-reduce:transition-none"
          />
        </a>
      ) : (
        <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text">
          {title}
        </p>
      )}

      {authorsText ? (
        <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-gemini-text-subtle">
          <Users className="size-3 shrink-0 opacity-75" aria-hidden="true" />
          <span className="truncate">{authorsText}</span>
        </div>
      ) : null}

      {cleanedAbstract ? (
        <div className="mt-1.5">
          <p
            className={cn(
              "text-xs leading-relaxed text-gemini-text-muted",
              !abstractExpanded && "line-clamp-3",
            )}
          >
            {cleanedAbstract}
          </p>

          {canToggleAbstract || arxivPdfHref || secondaryDoiHref ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px]">
              {canToggleAbstract ? (
                <button
                  type="button"
                  aria-expanded={abstractExpanded}
                  onClick={() => setAbstractExpanded((prev) => !prev)}
                  className="cursor-pointer font-medium text-gemini-accent hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {abstractExpanded ? "Show less" : "Read abstract"}
                </button>
              ) : null}

              {arxivPdfHref ? (
                <a
                  href={arxivPdfHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-gemini-text-subtle transition-colors hover:text-gemini-text"
                >
                  <FileText className="size-3 shrink-0" aria-hidden="true" />
                  <span>arXiv PDF</span>
                </a>
              ) : null}

              {secondaryDoiHref ? (
                <a
                  href={secondaryDoiHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-gemini-text-subtle transition-colors hover:text-gemini-text"
                >
                  <GraduationCap
                    className="size-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span>DOI</span>
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
});

export const ResearchPaperList = memo(function ResearchPaperList({
  papers,
}: {
  papers: readonly ResearchPaperItem[];
}) {
  if (papers.length === 0) return null;

  return (
    <ol className="flex flex-col gap-2 px-1">
      {papers.map((paper, index) => (
        <ResearchPaperItemCard
          key={`${paper.paperId || paper.primaryId}-${index}`}
          paper={paper}
          index={index}
        />
      ))}
    </ol>
  );
});
