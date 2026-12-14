import { Calendar, ExternalLink } from "lucide-react";
import type { WebSearchSource } from "@satyaki/types";
import {
  cleanReadableText,
  safeWebHref,
  sourceDisplayLabel,
  sourceHostname,
} from "@/common/utils/url";

export function WebSearchSourceItem({
  source,
  index,
}: {
  source: WebSearchSource;
  index: number;
}) {
  const href = safeWebHref(source.url);
  const label = sourceDisplayLabel(source.url, source.title);
  const host = sourceHostname(source.url);
  const preview = source.snippet ? cleanReadableText(source.snippet) : "";

  return (
    <li
      value={index + 1}
      className="group flex flex-col justify-between rounded-xl border border-gemini-border/70 bg-gemini-bg/75 p-3 transition-colors hover:border-gemini-accent/45 hover:bg-gemini-surface-hover/50"
    >
      <div>
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-gemini-text-subtle">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
            <span className="inline-flex size-4 shrink-0 items-center justify-center rounded bg-gemini-surface font-mono text-[10px] text-gemini-text-muted">
              {index + 1}
            </span>
            <span className="truncate">{host}</span>
          </span>
          {source.publishedAt ? (
            <span className="inline-flex shrink-0 items-center gap-1">
              <Calendar className="size-2.5" />
              <span>{source.publishedAt}</span>
            </span>
          ) : null}
        </div>

        <div className="mt-1.5">
          {href ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-start gap-1 text-[12.5px] leading-snug font-medium text-gemini-accent underline decoration-gemini-accent/35 underline-offset-2 transition-colors hover:decoration-gemini-accent"
            >
              <span className="line-clamp-2">{label}</span>
              <ExternalLink className="mt-0.5 size-3 shrink-0" />
            </a>
          ) : (
            <span className="line-clamp-2 text-[12.5px] leading-snug font-medium text-gemini-text">
              {label}
            </span>
          )}
        </div>

        {preview ? (
          <p className="mt-1.5 line-clamp-3 text-[11.5px] leading-relaxed text-gemini-text-muted">
            {preview}
          </p>
        ) : null}
      </div>
    </li>
  );
}
