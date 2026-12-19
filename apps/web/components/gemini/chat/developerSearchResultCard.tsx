"use client";

import { memo, useState } from "react";
import { ExternalLink, Link2 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import type { DeveloperResultKind, DeveloperSearchItem } from "@satyaki/types";
import { cleanReadableText, parseSourceUrlMeta, safeWebHref } from "@/common";
import { SourceFaviconAvatar } from "./webSearchSourceCard";

const EXCERPT_COLLAPSE_THRESHOLD = 210;

const KIND_LABELS: Readonly<Record<DeveloperResultKind, string>> = {
  doc: "Doc",
  readme: "README",
  issue: "Issue",
  pull_request: "PR",
  web: "Web",
};

export const DeveloperSearchItemCard = memo(function DeveloperSearchItemCard({
  item,
  index,
}: {
  item: DeveloperSearchItem;
  index: number;
}) {
  const [expanded, setExpanded] = useState(false);

  const { href, host, faviconUrl } = parseSourceUrlMeta(item.url);
  const title = cleanReadableText(item.title) || host;
  const primaryPassage = item.passages[0];
  const cleanedPreview = primaryPassage
    ? cleanReadableText(primaryPassage.text)
    : "";
  const extraPassageCount = Math.max(0, item.passages.length - 1);
  const canToggle =
    cleanedPreview.length > EXCERPT_COLLAPSE_THRESHOLD || extraPassageCount > 0;
  const primaryCitationHref = primaryPassage?.citationUrl
    ? safeWebHref(primaryPassage.citationUrl)
    : undefined;
  const showCitationLink =
    Boolean(primaryCitationHref) && primaryCitationHref !== href;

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

        <span className="max-w-36 truncate font-medium">{host}</span>

        <Badge
          variant="secondary"
          className="h-4.5 rounded-md border-0 bg-gemini-surface px-1.5 font-mono text-[10.5px] font-medium text-gemini-text"
        >
          {KIND_LABELS[item.kind]}
        </Badge>

        {item.license ? (
          <Badge
            variant="secondary"
            className="h-4.5 rounded-md border-0 bg-gemini-accent/12 px-1.5 text-[10px] font-medium text-gemini-accent"
          >
            {item.license}
          </Badge>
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

      {cleanedPreview ? (
        <div className="mt-1.5 space-y-1.5">
          <p
            className={cn(
              "text-xs leading-relaxed text-gemini-text-muted",
              !expanded && "line-clamp-3",
            )}
          >
            {cleanedPreview}
          </p>

          {expanded && extraPassageCount > 0
            ? item.passages.slice(1).map((passage, passageIdx) => {
                const text = cleanReadableText(passage.text);
                const citationHref = passage.citationUrl
                  ? safeWebHref(passage.citationUrl)
                  : undefined;
                if (!text) return null;
                return (
                  <div
                    key={passageIdx}
                    className="border-t border-gemini-border/45 pt-1.5"
                  >
                    <p className="text-xs leading-relaxed text-gemini-text-muted">
                      {text}
                    </p>
                    {citationHref && citationHref !== href ? (
                      <a
                        href={citationHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-gemini-text-subtle transition-colors hover:text-gemini-text"
                      >
                        <Link2 className="size-3 shrink-0" aria-hidden="true" />
                        <span>Passage link</span>
                      </a>
                    ) : null}
                  </div>
                );
              })
            : null}

          {canToggle || showCitationLink ? (
            <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
              {canToggle ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((prev) => !prev)}
                  className="cursor-pointer font-medium text-gemini-accent hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {expanded
                    ? "Show less"
                    : extraPassageCount > 0
                      ? `Read ${extraPassageCount + 1} excerpts`
                      : "Read excerpt"}
                </button>
              ) : null}

              {showCitationLink && primaryCitationHref ? (
                <a
                  href={primaryCitationHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-gemini-text-subtle transition-colors hover:text-gemini-text"
                >
                  <Link2 className="size-3 shrink-0" aria-hidden="true" />
                  <span>Citation</span>
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
});

export const DeveloperSearchResultList = memo(
  function DeveloperSearchResultList({
    items,
  }: {
    items: readonly DeveloperSearchItem[];
  }) {
    if (items.length === 0) return null;

    return (
      <ol className="flex flex-col gap-2 px-1">
        {items.map((item, index) => (
          <DeveloperSearchItemCard
            key={`${item.id}-${index}`}
            item={item}
            index={index}
          />
        ))}
      </ol>
    );
  },
);
