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
    <Avatar
      className={cn(
        "size-4.5 shrink-0 ring-1 ring-gemini-border/70",
        className,
      )}
    >
      {faviconUrl ? <AvatarImage src={faviconUrl} alt="" /> : null}
      <AvatarFallback className="bg-gemini-surface text-[10px] font-medium text-gemini-text-muted">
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
      <span className="flex shrink-0 items-center -space-x-1.5">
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
      <div className="flex items-center gap-2 text-xs text-gemini-text-muted">
        <SourceFaviconAvatar faviconUrl={faviconUrl} />

        <span className="truncate font-medium">{host}</span>

        {verified ? (
          <ShieldCheck
            aria-hidden="true"
            className="size-3.5 shrink-0 text-gemini-text-subtle"
          />
        ) : null}

        {publishedAt ? (
          <span className="ml-auto shrink-0 text-[11px] text-gemini-text-subtle">
            {publishedAt}
          </span>
        ) : null}
      </div>

      <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text transition-colors duration-150 group-hover:text-gemini-accent motion-reduce:transition-none">
        {label}
      </p>

      {preview ? (
        <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-gemini-text-muted">
          {preview}
        </p>
      ) : null}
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

  const itemClassName =
    "group block rounded-xl px-2.5 py-2.5 transition-colors duration-150 hover:bg-gemini-surface-hover/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none";

  return (
    <li value={index + 1}>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={itemClassName}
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
        <div className="block rounded-xl px-2.5 py-2.5">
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
