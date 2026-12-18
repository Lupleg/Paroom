import { z } from "zod";

import type { SettingKey } from "@/types/settings";

export const RESOLUTIONS = ["1280x720", "1920x1080", "2560x1440", "3840x2160"] as const;
export const FRAME_RATES = ["24", "30", "60"] as const;
export const QUALITIES = ["standard", "high", "maximum"] as const;
export const WEBCAM_POSITIONS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export const COUNTDOWNS = ["0", "3", "5", "10"] as const;
export const THEMES = ["system", "light", "dark"] as const;

export const RESOLUTION_OPTIONS = [
  { value: "1280x720", label: "720p" },
  { value: "1920x1080", label: "1080p" },
  { value: "2560x1440", label: "1440p" },
  { value: "3840x2160", label: "4K" },
] as const;

export const FRAME_RATE_OPTIONS = [
  { value: "24", label: "24 fps" },
  { value: "30", label: "30 fps" },
  { value: "60", label: "60 fps" },
] as const;

export const QUALITY_OPTIONS = [
  { value: "standard", label: "Standard" },
  { value: "high", label: "High" },
  { value: "maximum", label: "Maximum" },
] as const;

export const WEBCAM_OPTIONS = [
  { value: "top-left", label: "Top left" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-right", label: "Bottom right" },
] as const;

export const COUNTDOWN_OPTIONS = [
  { value: "0", label: "None" },
  { value: "3", label: "3 seconds" },
  { value: "5", label: "5 seconds" },
  { value: "10", label: "10 seconds" },
] as const;

export const THEME_OPTIONS = [
  { value: "system", label: "Match system" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

export function isAbsolutePath(value: string): boolean {
  if (value.length === 0 || value.length > 1024 || value.includes("\0")) {
    return false;
  }
  return value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\");
}

const deviceId = z
  .string()
  .min(1)
  .max(512)
  .refine((value) => !/[\u0000-\u001f"';]/.test(value), "Device id contains unsupported characters");

export const settingUpdateSchema = z.discriminatedUnion("key", [
  z.object({ key: z.literal("resolution"), value: z.enum(RESOLUTIONS) }),
  z.object({ key: z.literal("frame_rate"), value: z.enum(FRAME_RATES) }),
  z.object({ key: z.literal("video_quality"), value: z.enum(QUALITIES) }),
  z.object({
    key: z.literal("save_location"),
    value: z.string().min(1).max(1024).refine(isAbsolutePath, "Choose an absolute folder path"),
  }),
  z.object({ key: z.literal("microphone_id"), value: deviceId }),
  z.object({ key: z.literal("camera_id"), value: deviceId }),
  z.object({ key: z.literal("webcam_position"), value: z.enum(WEBCAM_POSITIONS) }),
  z.object({ key: z.literal("countdown_seconds"), value: z.enum(COUNTDOWNS) }),
  z.object({ key: z.literal("theme"), value: z.enum(THEMES) }),
]);

export function parseSettingUpdate(key: SettingKey, value: string): string | null {
  const parsed = settingUpdateSchema.safeParse({ key, value });
  if (!parsed.success) {
    return null;
  }
  return parsed.data.value;
}
