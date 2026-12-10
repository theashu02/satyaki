"use client";

import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
} from "react";
import {
  DEFAULT_IMAGE_MESH_PALETTE,
  type ImageMeshPalette,
} from "./imageTemplates";

export interface ImageMeshBackdropHandle {
  setScrollBlend: (
    leftPalette: ImageMeshPalette,
    rightPalette: ImageMeshPalette,
    weight: number,
  ) => void;
}

function applySlotPalette(
  slotEl: HTMLDivElement | null,
  palette: ImageMeshPalette,
) {
  if (!slotEl) return;
  slotEl.style.setProperty("--mesh-base", palette.base);
  slotEl.style.setProperty("--mesh-primary", palette.primary);
  slotEl.style.setProperty("--mesh-surface", palette.surface);
  slotEl.style.setProperty("--mesh-cluster", palette.cluster);
  slotEl.style.setProperty("--mesh-xdc", palette.xdc);
}

function MeshSlot({
  slotRef,
  initialPalette,
  initialOpacity,
  initialZIndex,
}: {
  slotRef: React.RefObject<HTMLDivElement | null>;
  initialPalette: ImageMeshPalette;
  initialOpacity: number;
  initialZIndex: number;
}) {
  return (
    <div
      ref={slotRef}
      className="image-mesh-slot"
      style={
        {
          "--mesh-base": initialPalette.base,
          "--mesh-primary": initialPalette.primary,
          "--mesh-surface": initialPalette.surface,
          "--mesh-cluster": initialPalette.cluster,
          "--mesh-xdc": initialPalette.xdc,
          opacity: initialOpacity,
          zIndex: initialZIndex,
        } as React.CSSProperties
      }
    >
      <div className="image-mesh-container">
        <div className="image-mesh-node image-mesh-node-1" />
        <div className="image-mesh-node image-mesh-node-2" />
        <div className="image-mesh-node image-mesh-node-3" />
        <div className="image-mesh-node image-mesh-node-4" />
      </div>
    </div>
  );
}

export const ImageMeshBackdrop = forwardRef<ImageMeshBackdropHandle>(
  function ImageMeshBackdrop(_, ref) {
    const slot0Ref = useRef<HTMLDivElement>(null);
    const slot1Ref = useRef<HTMLDivElement>(null);
    const prevLeftRef = useRef<ImageMeshPalette>(DEFAULT_IMAGE_MESH_PALETTE);
    const prevRightRef = useRef<ImageMeshPalette>(DEFAULT_IMAGE_MESH_PALETTE);
    const prevWeightRef = useRef<number>(0);

    const setScrollBlend = useCallback(
      (
        leftPalette: ImageMeshPalette,
        rightPalette: ImageMeshPalette,
        rawWeight: number,
      ) => {
        const weight = Math.min(1, Math.max(0, rawWeight));

        if (prevLeftRef.current !== leftPalette) {
          prevLeftRef.current = leftPalette;
          applySlotPalette(slot0Ref.current, leftPalette);
        }
        if (prevRightRef.current !== rightPalette) {
          prevRightRef.current = rightPalette;
          applySlotPalette(slot1Ref.current, rightPalette);
        }
        if (Math.abs(prevWeightRef.current - weight) >= 0.002) {
          prevWeightRef.current = weight;
          if (slot1Ref.current) {
            slot1Ref.current.style.opacity = weight.toFixed(4);
          }
        }
      },
      [],
    );

    useImperativeHandle(ref, () => ({ setScrollBlend }), [setScrollBlend]);

    return (
      <div aria-hidden="true" className="image-mesh-backdrop">
        <div className="image-mesh-slots">
          <MeshSlot
            slotRef={slot0Ref}
            initialPalette={DEFAULT_IMAGE_MESH_PALETTE}
            initialOpacity={1}
            initialZIndex={0}
          />
          <MeshSlot
            slotRef={slot1Ref}
            initialPalette={DEFAULT_IMAGE_MESH_PALETTE}
            initialOpacity={0}
            initialZIndex={1}
          />
        </div>
        <div className="image-mesh-vignette" />
      </div>
    );
  },
);
