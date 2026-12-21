import type { CropRect } from "@/types/studio";

export const FULL_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 };

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isFullCrop(crop: CropRect): boolean {
  return crop.x <= 0.005 && crop.y <= 0.005 && crop.width >= 0.99 && crop.height >= 0.99;
}

export function normalizeCrop(crop: CropRect): CropRect {
  const width = clamp(crop.width, 0.05, 1);
  const height = clamp(crop.height, 0.05, 1);
  return {
    x: clamp(crop.x, 0, 1 - width),
    y: clamp(crop.y, 0, 1 - height),
    width,
    height,
  };
}

export function hasStudioEdits(input: {
  startMs: number;
  endMs: number;
  durationMs: number;
  crop: CropRect;
  textCount: number;
  volume: number;
  muted: boolean;
  fadeInMs: number;
  fadeOutMs: number;
}): boolean {
  return (
    input.startMs > 0 ||
    input.endMs < input.durationMs ||
    !isFullCrop(input.crop) ||
    input.textCount > 0 ||
    input.volume !== 1 ||
    input.muted ||
    input.fadeInMs > 0 ||
    input.fadeOutMs > 0
  );
}

export function formatClock(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const tenths = Math.floor((Math.max(0, milliseconds) % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths}`;
}
