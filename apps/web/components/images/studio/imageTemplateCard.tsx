"use client";

import { memo, useState } from "react";
import Image from "next/image";
import { Check, Share2 } from "lucide-react";
import type { ImageInspirationCard } from "@satyaki/types/image-templates";
import { cn } from "@repo/ui/utils";
import { useClipboardCopy } from "@/common/hooks";
import { shouldBypassNextImageOptimization } from "@/common/utils/imageUtils";
import { IMAGE_TEMPLATE_CARD_STYLES } from "@/css/images.styles";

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
  const ShareIcon = copied ? Check : Share2;

  const handleShare = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const shareUrl = `${window.location.origin}/app/image?template=${encodeURIComponent(card.id)}`;
    await copyText(shareUrl);
  };

  return (
    <div
      style={{ "--card-index": cardIndex } as React.CSSProperties}
      className={cn(
        IMAGE_TEMPLATE_CARD_STYLES.card,
        isSelected && IMAGE_TEMPLATE_CARD_STYLES.cardSelected,
      )}
    >
      <button
        role="radio"
        onClick={() => onSelect(card, cardIndex)}
        className={cn(IMAGE_TEMPLATE_CARD_STYLES.button, card.backdropClass)}
      >
        <div
          className={IMAGE_TEMPLATE_CARD_STYLES.accentOverlay}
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
            className={IMAGE_TEMPLATE_CARD_STYLES.art}
          />
        ) : null}

        <div className={IMAGE_TEMPLATE_CARD_STYLES.topScrim} />
        <div className={IMAGE_TEMPLATE_CARD_STYLES.bottomScrim} />

        <span className={IMAGE_TEMPLATE_CARD_STYLES.creatorRow}>
          <span className={cn(IMAGE_TEMPLATE_CARD_STYLES.creatorBadge, card.badgeBg)}>
            {card.creator.slice(0, 1)}
          </span>
          <span className={IMAGE_TEMPLATE_CARD_STYLES.creatorName}>{card.creator}</span>
        </span>

        <span className={IMAGE_TEMPLATE_CARD_STYLES.title}>{card.title}</span>
      </button>

      <button
        onClick={(event) => void handleShare(event)}
        className={cn(
          IMAGE_TEMPLATE_CARD_STYLES.shareBtn,
          isCentered
            ? IMAGE_TEMPLATE_CARD_STYLES.shareActive
            : IMAGE_TEMPLATE_CARD_STYLES.shareInactive,
        )}
      >
        <ShareIcon className={IMAGE_TEMPLATE_CARD_STYLES.shareIcon} />
      </button>
    </div>
  );
});
