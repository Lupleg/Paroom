import { describe, expect, it } from "vitest";

import { isAbsolutePath, parseSettingUpdate } from "./settings";

describe("parseSettingUpdate", () => {
  it("accepts the recording preferences the backend stores", () => {
    expect(parseSettingUpdate("resolution", "1920x1080")).toBe("1920x1080");
    expect(parseSettingUpdate("frame_rate", "60")).toBe("60");
    expect(parseSettingUpdate("theme", "dark")).toBe("dark");
    expect(parseSettingUpdate("countdown_seconds", "0")).toBe("0");
  });

  it("rejects values the database will not store", () => {
    expect(parseSettingUpdate("resolution", "800x600")).toBeNull();
    expect(parseSettingUpdate("theme", "neon")).toBeNull();
    expect(parseSettingUpdate("frame_rate", "120")).toBeNull();
    expect(parseSettingUpdate("save_location", "Movies/Paroom")).toBeNull();
    expect(parseSettingUpdate("camera_id", "cam';drop")).toBeNull();
  });
});

describe("isAbsolutePath", () => {
  it("accepts macOS and Windows absolute paths", () => {
    expect(isAbsolutePath("/Users/me/Movies/Paroom")).toBe(true);
    expect(isAbsolutePath("C:\\Users\\me\\Videos\\Paroom")).toBe(true);
    expect(isAbsolutePath("")).toBe(false);
    expect(isAbsolutePath("relative/paroom")).toBe(false);
  });
});
