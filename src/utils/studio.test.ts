import { describe, expect, it } from "vitest";

import type { Clip, StudioProject } from "@/types/studio";
import {
  applyAspect,
  clipDurationMs,
  formatClock,
  isFullCrop,
  normalizeCrop,
  rippleDelete,
  splitClip,
  timelineDurationMs,
} from "./studio";

const clip: Clip = {
  id: "clip-main",
  trackId: "v1",
  recordingId: "rec-1",
  sourcePath: "/tmp/demo.mp4",
  timelineStartMs: 0,
  sourceInMs: 0,
  sourceOutMs: 4_000,
  sourceDurationMs: 4_000,
  speed: 1,
  reverse: false,
  volume: 1,
  muted: false,
  fadeInMs: 0,
  fadeOutMs: 0,
  transform: { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 },
  keyframes: [],
  transition: null,
  chroma: null,
  removeBackground: false,
  noiseReduction: false,
  crop: null,
};

function project(clips: Clip[] = [clip]): StudioProject {
  return {
    recordingId: "rec-1",
    title: "Demo",
    aspect: "16:9",
    canvasWidth: 1920,
    canvasHeight: 1080,
    fps: 30,
    focusX: 0.5,
    focusY: 0.5,
    tracks: [{ id: "v1", kind: "video", name: "Video", muted: false, locked: false }],
    clips,
    titles: [],
    captions: [],
    color: { exposure: 0, contrast: 1, saturation: 1, temperature: 0 },
    lut: null,
    mix: { ducking: false, duckAmount: 0.35, masterVolume: 1 },
    export: { preset: "1080p", width: 1920, height: 1080, fps: 30, bitrateKbps: 12000, codec: "h264" },
    useProxy: false,
  };
}

describe("studio helpers", () => {
  it("treats a near-full rectangle as no crop", () => {
    expect(isFullCrop({ x: 0, y: 0, width: 1, height: 1 })).toBe(true);
    expect(isFullCrop({ x: 0.1, y: 0, width: 0.8, height: 1 })).toBe(false);
  });

  it("keeps a crop inside the frame", () => {
    expect(normalizeCrop({ x: 0.8, y: 0.8, width: 0.4, height: 0.4 })).toEqual({
      x: 0.6,
      y: 0.6,
      width: 0.4,
      height: 0.4,
    });
  });

  it("formats clip times", () => {
    expect(formatClock(0)).toBe("0:00.0");
    expect(formatClock(65_400)).toBe("1:05.4");
  });

  it("splits a clip at the playhead", () => {
    const next = splitClip(project(), "clip-main", 1_500);
    expect(next.clips).toHaveLength(2);
    expect(next.clips[0].sourceOutMs).toBe(1_500);
    expect(next.clips[1].timelineStartMs).toBe(1_500);
    expect(timelineDurationMs(next)).toBe(4_000);
  });

  it("ripple-deletes a clip and closes the gap", () => {
    const split = splitClip(project(), "clip-main", 1_000);
    const next = rippleDelete(split, split.clips[0].id);
    expect(next.clips).toHaveLength(1);
    expect(next.clips[0].timelineStartMs).toBe(0);
    expect(clipDurationMs(next.clips[0])).toBe(3_000);
  });

  it("switches aspect presets and export size", () => {
    const next = applyAspect(project(), "9:16");
    expect(next.canvasWidth).toBe(1080);
    expect(next.export.height).toBe(1920);
  });
});
