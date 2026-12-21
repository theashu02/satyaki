"use client";

import { memo, useState } from "react";
import Image from "next/image";
import { Check, Share2 } from "lucide-react";
import { cn } from "@repo/ui/utils";
import { useClipboardCopy } from "@/common/hooks";
import type { ImageInspirationCard } from "./imageTemplates";
import { shouldBypassNextImageOptimization } from "./imageUtils";

interface ImageTemplateCardProps {
  card: ImageInspirationCard;
  cardIndex: number;
  isSelected: boolean;
  isCentered: boolean;
  priority?: boolean;
  onSelect: (card: ImageInspirationCard, cardIndex: number) => void;
}

export const ImageTemplateCard = memo(function ImageTemplateCard({
  card,
  cardIndex,
  isSelected,
  isCentered,
  priority = false,
  onSelect,
}: ImageTemplateCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const { copied, copyText } = useClipboardCopy(1600);

  const handleShare = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const shareUrl = `${window.location.origin}/app/image?template=${encodeURIComponent(card.id)}`;
    await copyText(shareUrl);
  };

  return (
    <div
      style={{ "--card-index": cardIndex } as React.CSSProperties}
      className={cn(
        "image-carousel-card group overflow-hidden text-left text-white",
        isSelected && "ring-1 ring-white/25",
      )}
    >
      <button
        role="radio"
        onClick={() => onSelect(card, cardIndex)}
        className={cn(
          "relative block h-full w-full cursor-pointer overflow-hidden rounded-[inherit] bg-linear-to-br text-left",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white",
          card.backdropClass,
        )}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: card.accentGradient }}
        />

        {!imageFailed ? (
          <Image
            src={card.imageSrc}
            alt={card.title}
            fill
            unoptimized={shouldBypassNextImageOptimization(card.imageSrc)}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={isCentered ? "high" : "auto"}
            sizes="(max-width: 767px) 250px, 400px"
            onError={() => setImageFailed(true)}
            className="image-template-art object-cover transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : null}

        {/* Top scrim for creator attribution legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/45 via-black/15 to-transparent"
        />

        {/* Bottom scrim matching Gemini's template-name gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-black/65 via-black/25 to-transparent"
        />

        {/* Top-left creator attribution pill */}
        <span className="absolute left-5 top-5 z-10 flex max-w-[calc(100%-2.5rem)] items-center gap-2.5 sm:left-6 sm:top-6">
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold shadow-sm sm:size-8",
              card.badgeBg,
            )}
          >
            {card.creator.slice(0, 1)}
          </span>
          <span className="truncate text-[14px] font-[370] text-white/95 drop-shadow-xs sm:text-[15px]">
            {card.creator}
          </span>
        </span>

        {/* Bottom-left title */}
        <span className="absolute inset-x-5 bottom-5 z-10 truncate pr-11 text-[16px] font-[370] leading-snug text-white drop-shadow-xs sm:inset-x-6 sm:bottom-6 sm:text-[17px]">
          {card.title}
        </span>
      </button>

      {/* Bottom-right Share button visible smoothly on focused card */}
      <button
        onClick={(event) => void handleShare(event)}
        title={copied ? "Link copied" : "Share style"}
        className={cn(
          "image-card-share-btn absolute bottom-4 right-4 z-20 flex size-10 items-center justify-center rounded-full text-white transition-[background-color,transform] duration-150 hover:bg-white/18 active:scale-95",
          "focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white",
          isCentered ? "pointer-events-auto" : "pointer-events-none",
        )}
      >
        {copied ? (
          <Check className="size-4.5" />
        ) : (
          <Share2 className="size-4.5" />
        )}
      </button>
    </div>
  );
});
