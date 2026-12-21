import { describe, expect, it } from "vitest";

import { formatClock, hasStudioEdits, isFullCrop, normalizeCrop } from "./studio";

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

  it("detects when an edit would change the recording", () => {
    const clean = {
      startMs: 0,
      endMs: 4_000,
      durationMs: 4_000,
      crop: { x: 0, y: 0, width: 1, height: 1 },
      textCount: 0,
      volume: 1,
      muted: false,
      fadeInMs: 0,
      fadeOutMs: 0,
    };
    expect(hasStudioEdits(clean)).toBe(false);
    expect(hasStudioEdits({ ...clean, startMs: 400 })).toBe(true);
    expect(hasStudioEdits({ ...clean, textCount: 1 })).toBe(true);
  });
});
