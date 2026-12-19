"use client";

import {
  useRef,
  useState,
  type DragEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@repo/ui/utils";
import type { CursorUniformState } from "./shaders";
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
    if (event.dataTransfer.files?.length) {
      onAttachFiles(event.dataTransfer.files);
    }
  };

  return (
    <button
      type="button"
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
        "image-carousel-card media-gen-start-card group flex flex-col items-center justify-center overflow-hidden p-6 text-center text-gemini-text",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
        (isDragging || highlightRing) && "ring-2 ring-gemini-accent/80",
      )}
    >
      <span aria-hidden="true" className="media-gen-start-card-shell" />
      <MediaGenEndCardShader
        active={shaderActive || isDragging || highlightRing}
        focusTargetRef={iconRef}
        pointerRef={pointerRef}
      />
      <div className="relative z-10 flex flex-col items-center">
        <span
          ref={iconRef}
          className="mb-3 flex size-11.5 items-center justify-center rounded-full bg-black/8 text-gemini-text transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none dark:bg-white/12"
        >
          {icon}
        </span>
        <span className="max-w-44 text-balance text-[19px] font-[470] leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[20px] sm:leading-6">
          {title}
        </span>
        <span className="mt-2 max-w-52 text-[13px] font-normal leading-4.5 text-gemini-text-muted">
          {subtitle}
        </span>
      </div>
    </button>
  );
}
