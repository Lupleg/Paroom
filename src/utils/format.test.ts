import { describe, expect, it } from "vitest";

import { formatBytes, formatDuration, formatResolution } from "./format";

describe("formatBytes", () => {
  it("formats storage sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-1)).toBe("0 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1048576)).toBe("1 MB");
  });
});

describe("formatDuration", () => {
  it("formats millisecond durations", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65000)).toBe("1:05");
    expect(formatDuration(3661000)).toBe("1:01:01");
    expect(formatDuration(Number.NaN)).toBe("0:00");
  });
});

describe("formatResolution", () => {
  it("uses a multiplication sign", () => {
    expect(formatResolution("1920x1080")).toBe("1920 × 1080");
  });
});
