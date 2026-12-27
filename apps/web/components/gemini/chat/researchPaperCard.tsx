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
import { RESEARCH_PAPER_CARD_STYLES as s } from "@/css/chat.styles";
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
    <li value={index + 1} className={s.card}>
      <div className={s.metaRow}>
        <SourceFaviconAvatar
          faviconUrl={faviconUrl}
          className={s.favicon}
          iconClassName={s.faviconIcon}
        />

        <Badge variant="secondary" className={s.idBadge}>
          {idBadge}
        </Badge>

        {scoreLabel ? (
          <Badge variant="secondary" className={s.scoreBadge}>
            {scoreLabel}
          </Badge>
        ) : null}

        {paper.fullTextLicensed ? (
          <span title="Full text licensed" className={s.openLabel}>
            <BookOpenCheck className={s.openIcon} aria-hidden="true" />
            <span>Open</span>
          </span>
        ) : null}

        {publishedDate ? <span className={s.date}>{publishedDate}</span> : null}
      </div>

      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={s.titleLink}>
          <span className={s.titleLinkText}>{title}</span>
          <ExternalLink aria-hidden="true" className={s.externalIcon} />
        </a>
      ) : (
        <p className={s.titleText}>{title}</p>
      )}

      {authorsText ? (
        <div className={s.authorsRow}>
          <Users className={s.authorsIcon} aria-hidden="true" />
          <span className={s.authorsText}>{authorsText}</span>
        </div>
      ) : null}

      {cleanedAbstract ? (
        <div className={s.abstractWrap}>
          <p className={cn(s.abstractText, !abstractExpanded && s.abstractClamp)}>
            {cleanedAbstract}
          </p>

          {canToggleAbstract || arxivPdfHref || secondaryDoiHref ? (
            <div className={s.actionsRow}>
              {canToggleAbstract ? (
                <button
                  type="button"
                  aria-expanded={abstractExpanded}
                  onClick={() => setAbstractExpanded((prev) => !prev)}
                  className={s.toggleBtn}
                >
                  {abstractExpanded ? "Show less" : "Read abstract"}
                </button>
              ) : null}

              {arxivPdfHref ? (
                <a
                  href={arxivPdfHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={s.actionLink}
                >
                  <FileText className={s.actionIcon} aria-hidden="true" />
                  <span>arXiv PDF</span>
                </a>
              ) : null}

              {secondaryDoiHref ? (
                <a
                  href={secondaryDoiHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={s.actionLink}
                >
                  <GraduationCap className={s.actionIcon} aria-hidden="true" />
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
    <ol className={s.list}>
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
