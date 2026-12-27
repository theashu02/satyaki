"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { CONNECTOR_SECTION_STYLES } from "@/css/modals.styles";

interface ConnectorSectionProps {
  title: string;
  isFocused?: boolean;
  onToggleFocus: () => void;
  children: ReactNode;
}

export function ConnectorSection({
  title,
  isFocused = false,
  onToggleFocus,
  children,
}: ConnectorSectionProps) {
  return (
    <section className={CONNECTOR_SECTION_STYLES.root}>
      <div className={CONNECTOR_SECTION_STYLES.header}>
        <Button
          type="button"
          variant="ghost"
          onClick={onToggleFocus}
          className={CONNECTOR_SECTION_STYLES.titleBtn}
        >
          {isFocused ? (
            <ChevronLeft
              aria-hidden="true"
              className={CONNECTOR_SECTION_STYLES.chevronLeft}
            />
          ) : null}
          <span>{title}</span>
          {!isFocused ? (
            <ChevronRight
              aria-hidden="true"
              className={CONNECTOR_SECTION_STYLES.chevronRight}
            />
          ) : null}
        </Button>
      </div>

      <div className={CONNECTOR_SECTION_STYLES.grid}>
        {children}
      </div>
    </section>
  );
}

const SKELETON_SECTIONS = [0, 1] as const;
const SKELETON_ITEMS = [0, 1, 2, 3] as const;

export function ConnectorDirectorySkeleton() {
  return (
    <div className={CONNECTOR_SECTION_STYLES.skeletonRoot} aria-busy="true" aria-label="Loading apps">
      {SKELETON_SECTIONS.map((sectionIdx) => (
        <div key={sectionIdx} className={CONNECTOR_SECTION_STYLES.skeletonSection}>
          <Skeleton className={CONNECTOR_SECTION_STYLES.skeletonHeading} />
          <div className={CONNECTOR_SECTION_STYLES.skeletonGrid}>
            {SKELETON_ITEMS.map((itemIdx) => (
              <div key={itemIdx} className={CONNECTOR_SECTION_STYLES.skeletonRow}>
                <Skeleton className={CONNECTOR_SECTION_STYLES.skeletonTile} />
                <div className={CONNECTOR_SECTION_STYLES.skeletonTextWrap}>
                  <Skeleton className={CONNECTOR_SECTION_STYLES.skeletonTitle} />
                  <Skeleton className={CONNECTOR_SECTION_STYLES.skeletonDesc} />
                </div>
                <Skeleton className={CONNECTOR_SECTION_STYLES.skeletonPlus} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
