"use client";

import { memo } from "react";
import { Globe, ShieldCheck } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { cn } from "@repo/ui/utils";
import type { WebSearchSource } from "@satyaki/types";
import {
  cleanReadableText,
  parseSourceUrlMeta,
} from "@/common";
import { WEB_SEARCH_SOURCE_STYLES as s } from "@/css/chat.styles";
import { getDistinctPreviewFavicons } from "@/lib/gemini/webSearchPresentation";

export function SourceFaviconAvatar({
  faviconUrl,
  className,
  iconClassName = "size-2.5",
}: {
  faviconUrl?: string;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <Avatar className={cn(s.avatar, className)}>
      {faviconUrl ? <AvatarImage src={faviconUrl} alt="" /> : null}
      <AvatarFallback className={s.fallback}>
        <Globe className={iconClassName} aria-hidden="true" />
      </AvatarFallback>
    </Avatar>
  );
}

export const WebSearchSourceAvatarStack = memo(
  function WebSearchSourceAvatarStack({
    sources,
    maxCount = 3,
    sizeClassName = "size-5",
    ringClassName = "ring-2 ring-gemini-composer",
  }: {
    sources: readonly WebSearchSource[];
    maxCount?: number;
    sizeClassName?: string;
    ringClassName?: string;
  }) {
    const items = getDistinctPreviewFavicons(sources, maxCount);
    if (items.length === 0) return null;

    return (
      <span className={s.stack}>
        {items.map((item) => (
          <SourceFaviconAvatar
            key={item.key}
            faviconUrl={item.faviconUrl}
            className={cn(sizeClassName, ringClassName)}
          />
        ))}
      </span>
    );
  },
);

function SourceItemBody({
  host,
  faviconUrl,
  label,
  preview,
  publishedAt,
  verified,
}: {
  host: string;
  faviconUrl?: string;
  label: string;
  preview: string;
  publishedAt?: string;
  verified: boolean;
}) {
  return (
    <>
      <div className={s.metaRow}>
        <SourceFaviconAvatar faviconUrl={faviconUrl} />

        <span className={s.host}>{host}</span>

        {verified ? (
          <ShieldCheck aria-hidden="true" className={s.verifiedIcon} />
        ) : null}

        {publishedAt ? <span className={s.date}>{publishedAt}</span> : null}
      </div>

      <p className={s.title}>{label}</p>

      {preview ? <p className={s.preview}>{preview}</p> : null}
    </>
  );
}

export const WebSearchSourceItem = memo(function WebSearchSourceItem({
  source,
  index,
}: {
  source: WebSearchSource;
  index: number;
}) {
  const { href, host, faviconUrl } = parseSourceUrlMeta(source.url);
  const cleanedTitle = source.title ? cleanReadableText(source.title) : "";
  const label = cleanedTitle || host;
  const preview = source.snippet ? cleanReadableText(source.snippet) : "";

  return (
    <li value={index + 1}>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={s.itemLink}
        >
          <SourceItemBody
            host={host}
            faviconUrl={faviconUrl}
            label={label}
            preview={preview}
            publishedAt={source.publishedAt}
            verified
          />
        </a>
      ) : (
        <div className={s.itemStatic}>
          <SourceItemBody
            host={host}
            faviconUrl={faviconUrl}
            label={label}
            preview={preview}
            publishedAt={source.publishedAt}
            verified={false}
          />
        </div>
      )}
    </li>
  );
});
