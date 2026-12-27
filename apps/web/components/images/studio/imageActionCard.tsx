"use client";

import { useRef, useState, type DragEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@repo/ui/utils";
import { IMAGE_ACTION_CARD_STYLES } from "@/css/images.styles";
import type { CursorUniformState } from "../shaders/endCard";
import { MediaGenEndCardShader } from "./mediaGenEndCardShader";

interface ImageActionCardProps {
  cardIndex: number;
  isCentered: boolean;
  shaderActive: boolean;
  icon: ReactNode;
  title: string;
  subtitle: string;
  ariaLabel: string;
  highlightRing?: boolean;
  onClick: () => void;
  onAttachFiles: (files: FileList | File[]) => void;
}

export function ImageActionCard({
  cardIndex,
  isCentered,
  shaderActive,
  icon,
  title,
  subtitle,
  ariaLabel,
  highlightRing = false,
  onClick,
  onAttachFiles,
}: ImageActionCardProps) {
  const [isDragging, setIsDragging] = useState(false);
  const iconRef = useRef<HTMLSpanElement>(null);
  const pointerRef = useRef<CursorUniformState>({
    uvX: 0.5,
    uvY: 0.4,
    velX: 0,
    velY: 0,
    presence: 0,
  });

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nextX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const nextY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    const cur = pointerRef.current;
    cur.velX = Math.max(-1, Math.min(1, (nextX - cur.uvX) * 18));
    cur.velY = Math.max(-1, Math.min(1, (nextY - cur.uvY) * 18));
    cur.uvX = nextX;
    cur.uvY = nextY;
    cur.presence = 1;
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) onAttachFiles(event.dataTransfer.files);
  };

  return (
    <button
      role="radio"
      aria-checked={isCentered}
      aria-label={ariaLabel}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => {
        pointerRef.current.presence = 0;
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      style={{ "--card-index": cardIndex } as React.CSSProperties}
      className={cn(
        IMAGE_ACTION_CARD_STYLES.card,
        (isDragging || highlightRing) && IMAGE_ACTION_CARD_STYLES.highlightRing,
      )}
    >
      <span className={IMAGE_ACTION_CARD_STYLES.shell} />
      <MediaGenEndCardShader
        active={shaderActive || isDragging || highlightRing}
        focusTargetRef={iconRef}
        pointerRef={pointerRef}
      />
      <div className={IMAGE_ACTION_CARD_STYLES.body}>
        <span ref={iconRef} className={IMAGE_ACTION_CARD_STYLES.iconWrap}>
          {icon}
        </span>
        <span className={IMAGE_ACTION_CARD_STYLES.title}>{title}</span>
        <span className={IMAGE_ACTION_CARD_STYLES.subtitle}>{subtitle}</span>
      </div>
    </button>
  );
}
