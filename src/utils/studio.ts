import type {
  AspectPreset,
  Clip,
  Keyframe,
  StudioProject,
  Transform,
} from "@/types/studio";

export const FULL_CROP = { x: 0, y: 0, width: 1, height: 1 };
export const MIN_CLIP_MS = 80;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isFullCrop(crop: { x: number; y: number; width: number; height: number }): boolean {
  return crop.x <= 0.005 && crop.y <= 0.005 && crop.width >= 0.99 && crop.height >= 0.99;
}

export function normalizeCrop(crop: { x: number; y: number; width: number; height: number }) {
  const width = clamp(crop.width, 0.05, 1);
  const height = clamp(crop.height, 0.05, 1);
  return {
    x: clamp(crop.x, 0, 1 - width),
    y: clamp(crop.y, 0, 1 - height),
    width,
    height,
  };
}

export function formatClock(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const tenths = Math.floor((Math.max(0, milliseconds) % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

export function clipDurationMs(clip: Clip): number {
  const speed = clamp(clip.speed, 0.25, 4);
  return Math.max(MIN_CLIP_MS, Math.round((clip.sourceOutMs - clip.sourceInMs) / speed));
}

export function clipEndMs(clip: Clip): number {
  return clip.timelineStartMs + clipDurationMs(clip);
}

export function timelineDurationMs(project: StudioProject): number {
  const clipEnd = project.clips.reduce((max, clip) => Math.max(max, clipEndMs(clip)), 0);
  const titleEnd = project.titles.reduce((max, title) => Math.max(max, title.endMs), 0);
  const captionEnd = project.captions.reduce((max, caption) => Math.max(max, caption.endMs), 0);
  return Math.max(clipEnd, titleEnd, captionEnd, MIN_CLIP_MS);
}

export function sourceTimeMs(clip: Clip, playheadMs: number): number {
  const local = clamp(playheadMs - clip.timelineStartMs, 0, clipDurationMs(clip));
  const sourceDelta = local * clip.speed;
  if (clip.reverse) {
    return clamp(clip.sourceOutMs - sourceDelta, clip.sourceInMs, clip.sourceOutMs);
  }
  return clamp(clip.sourceInMs + sourceDelta, clip.sourceInMs, clip.sourceOutMs);
}

export function clipAtPlayhead(project: StudioProject, trackId: string, playheadMs: number): Clip | null {
  return (
    project.clips.find(
      (clip) =>
        clip.trackId === trackId &&
        playheadMs >= clip.timelineStartMs &&
        playheadMs < clipEndMs(clip),
    ) ?? null
  );
}

export function splitClip(project: StudioProject, clipId: string, playheadMs: number): StudioProject {
  const clip = project.clips.find((item) => item.id === clipId);
  if (!clip) {
    return project;
  }
  if (playheadMs <= clip.timelineStartMs + MIN_CLIP_MS || playheadMs >= clipEndMs(clip) - MIN_CLIP_MS) {
    return project;
  }
  const local = playheadMs - clip.timelineStartMs;
  const sourceSplit = clip.reverse
    ? clip.sourceOutMs - local * clip.speed
    : clip.sourceInMs + local * clip.speed;
  const left: Clip = {
    ...clip,
    sourceOutMs: clip.reverse ? clip.sourceOutMs : Math.round(sourceSplit),
    sourceInMs: clip.reverse ? Math.round(sourceSplit) : clip.sourceInMs,
  };
  const right: Clip = {
    ...clip,
    id: `${clip.id}-b-${Math.round(playheadMs)}`,
    timelineStartMs: Math.round(playheadMs),
    sourceInMs: clip.reverse ? clip.sourceInMs : Math.round(sourceSplit),
    sourceOutMs: clip.reverse ? Math.round(sourceSplit) : clip.sourceOutMs,
    fadeInMs: 0,
    transition: null,
  };
  left.fadeOutMs = 0;
  return {
    ...project,
    clips: project.clips.flatMap((item) => (item.id === clipId ? [left, right] : [item])),
  };
}

export function rippleDelete(project: StudioProject, clipId: string): StudioProject {
  const clip = project.clips.find((item) => item.id === clipId);
  if (!clip) {
    return project;
  }
  const duration = clipDurationMs(clip);
  return {
    ...project,
    clips: project.clips
      .filter((item) => item.id !== clipId)
      .map((item) =>
        item.trackId === clip.trackId && item.timelineStartMs >= clip.timelineStartMs
          ? { ...item, timelineStartMs: Math.max(0, item.timelineStartMs - duration) }
          : item,
      ),
  };
}

export function canvasForAspect(aspect: AspectPreset): { width: number; height: number } {
  if (aspect === "9:16") {
    return { width: 1080, height: 1920 };
  }
  if (aspect === "1:1") {
    return { width: 1080, height: 1080 };
  }
  return { width: 1920, height: 1080 };
}

export function applyAspect(project: StudioProject, aspect: AspectPreset): StudioProject {
  const canvas = canvasForAspect(aspect);
  return {
    ...project,
    aspect,
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    export: {
      ...project.export,
      width: canvas.width,
      height: canvas.height,
      preset: aspect === "9:16" ? "tiktok" : aspect === "1:1" ? "square" : "1080p",
    },
  };
}

export function interpolateTransform(clip: Clip, playheadMs: number): Transform {
  if (clip.keyframes.length === 0) {
    return clip.transform;
  }
  const local = playheadMs - clip.timelineStartMs;
  const frames = [...clip.keyframes].sort((a, b) => a.timeMs - b.timeMs);
  if (local <= frames[0].timeMs) {
    return frames[0];
  }
  const last = frames[frames.length - 1];
  if (local >= last.timeMs) {
    return last;
  }
  for (let index = 0; index < frames.length - 1; index += 1) {
    const left = frames[index];
    const right = frames[index + 1];
    if (local >= left.timeMs && local <= right.timeMs) {
      const span = Math.max(1, right.timeMs - left.timeMs);
      const t = (local - left.timeMs) / span;
      return {
        x: lerp(left.x, right.x, t),
        y: lerp(left.y, right.y, t),
        scale: lerp(left.scale, right.scale, t),
        rotation: lerp(left.rotation, right.rotation, t),
        opacity: lerp(left.opacity, right.opacity, t),
      };
    }
  }
  return clip.transform;
}

export function upsertKeyframe(clip: Clip, playheadMs: number): Clip {
  const timeMs = Math.round(clamp(playheadMs - clip.timelineStartMs, 0, clipDurationMs(clip)));
  const transform = interpolateTransform(clip, playheadMs);
  const next: Keyframe = { timeMs, ...transform };
  const keyframes = clip.keyframes.filter((frame) => Math.abs(frame.timeMs - timeMs) > 20);
  keyframes.push(next);
  keyframes.sort((a, b) => a.timeMs - b.timeMs);
  return { ...clip, keyframes };
}

export function frameStepMs(project: StudioProject): number {
  return Math.max(1, Math.round(1000 / Math.max(1, project.fps || 30)));
}

function lerp(left: number, right: number, t: number): number {
  return left + (right - left) * t;
}
