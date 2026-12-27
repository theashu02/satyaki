"use client";

import { memo, useState } from "react";
import { ExternalLink, Link2 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import type { DeveloperResultKind, DeveloperSearchItem } from "@satyaki/types";
import { cleanReadableText, parseSourceUrlMeta, safeWebHref } from "@/common";
import { DEV_RESULT_CARD_STYLES as s } from "@/css/chat.styles";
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
    <li value={index + 1} className={s.card}>
      <div className={s.metaRow}>
        <SourceFaviconAvatar
          faviconUrl={faviconUrl}
          className={s.favicon}
          iconClassName={s.faviconIcon}
        />

        <span className={s.host}>{host}</span>

        <Badge variant="secondary" className={s.kindBadge}>
          {KIND_LABELS[item.kind]}
        </Badge>

        {item.license ? (
          <Badge variant="secondary" className={s.licenseBadge}>
            {item.license}
          </Badge>
        ) : null}
      </div>

      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={s.titleLink}>
          <span className={s.titleLinkText}>{title}</span>
          <ExternalLink aria-hidden="true" className={s.externalIcon} />
        </a>
      ) : (
        <p className={s.titleText}>{title}</p>
      )}

      {cleanedPreview ? (
        <div className={s.previewWrap}>
          <p className={cn(s.previewText, !expanded && s.previewClamp)}>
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
                  <div key={passageIdx} className={s.extraPassage}>
                    <p className={s.previewText}>{text}</p>
                    {citationHref && citationHref !== href ? (
                      <a
                        href={citationHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={s.passageLink}
                      >
                        <Link2 className={s.linkIcon} aria-hidden="true" />
                        <span>Passage link</span>
                      </a>
                    ) : null}
                  </div>
                );
              })
            : null}

          {canToggle || showCitationLink ? (
            <div className={s.citationRow}>
              {canToggle ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((prev) => !prev)}
                  className={s.toggleBtn}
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
                  className={s.citationLink}
                >
                  <Link2 className={s.linkIcon} aria-hidden="true" />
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
      <ol className={s.list}>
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
