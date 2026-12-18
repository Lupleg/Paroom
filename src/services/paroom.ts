import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import type { DashboardStats, Recording, RecordingSort, SortDirection } from "@/types/recording";
import type { AppInfo, AppSettings, SettingKey } from "@/types/settings";

export const DESKTOP_REQUIRED =
  "This view is running outside the Paroom desktop window, so the local library is unavailable.";

export function inDesktopShell(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function errorMessage(error: unknown): string {
  if (typeof error === "string" && error.length > 0) {
    return error;
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "Something went wrong.";
}

export function getDashboard(): Promise<DashboardStats> {
  return invoke("get_dashboard");
}

export function listRecordings(input: {
  search: string;
  sort: RecordingSort;
  direction: SortDirection;
}): Promise<Recording[]> {
  return invoke("list_recordings", input);
}

export function getSettings(): Promise<AppSettings> {
  return invoke("get_settings");
}

export function updateSetting(key: SettingKey, value: string): Promise<AppSettings> {
  return invoke("update_setting", { key, value });
}

export function getAppInfo(): Promise<AppInfo> {
  return invoke("get_app_info");
}

export function openRecording(id: string): Promise<void> {
  return invoke("open_recording", { id });
}

export function beginRecording(): Promise<{ id: string; filePath: string }> {
  return invoke("begin_recording");
}

export function stopRecording(): Promise<Recording> {
  return invoke("stop_recording");
}

export function revealSaveLocation(): Promise<void> {
  return invoke("reveal_save_location");
}

export async function chooseSaveFolder(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Choose where Paroom saves recordings",
  });
  return typeof selected === "string" ? selected : null;
}
