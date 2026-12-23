import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";

import type { DashboardStats, Recording, RecordingSort, SortDirection } from "@/types/recording";
import type { AppInfo, AppSettings, SettingKey } from "@/types/settings";
import type {
  Caption,
  MediaProbe,
  StudioMedia,
  StudioProject,
  StudioSession,
  StudioStatus,
  StudioVersion,
} from "@/types/studio";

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

export function deleteRecording(id: string): Promise<void> {
  return invoke("delete_recording", { id });
}

export type CaptureMode = "screen" | "area" | "camera";

export type AreaRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function beginRecording(input: {
  mode: CaptureMode;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}): Promise<{ id: string; filePath: string }> {
  return invoke("begin_recording", input);
}

export function stopRecording(): Promise<Recording> {
  return invoke("stop_recording");
}

export function recordingStatus(): Promise<{ active: boolean; mode: string }> {
  return invoke("recording_status");
}

export function appendRecording(data: string): Promise<void> {
  return invoke("append_recording", { data });
}

export function openAreaSelector(): Promise<void> {
  return invoke("open_area_selector");
}

export function submitArea(area: AreaRect): Promise<void> {
  return invoke("submit_area", area);
}

export function cancelArea(): Promise<void> {
  return invoke("cancel_area");
}

export function chooseArea(): Promise<AreaRect | null> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let stopSelected: (() => void) | undefined;
    let stopCancelled: (() => void) | undefined;

    const finish = (value: AreaRect | null) => {
      if (settled) {
        return;
      }
      settled = true;
      stopSelected?.();
      stopCancelled?.();
      resolve(value);
    };

    void listen<AreaRect>("area-selected", (event) => finish(event.payload))
      .then((stop) => {
        stopSelected = stop;
        if (settled) {
          stop();
        }
      })
      .catch((error: unknown) => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      });

    void listen("area-cancelled", () => finish(null))
      .then((stop) => {
        stopCancelled = stop;
        if (settled) {
          stop();
        }
      })
      .catch((error: unknown) => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      });

    void openAreaSelector().catch((error: unknown) => {
      if (!settled) {
        settled = true;
        stopSelected?.();
        stopCancelled?.();
        reject(error);
      }
    });
  });
}

export function revealSaveLocation(): Promise<void> {
  return invoke("reveal_save_location");
}

export function getStudioStatus(): Promise<StudioStatus> {
  return invoke("get_studio_status");
}

export function probeStudioRecording(id: string): Promise<StudioMedia> {
  return invoke("probe_studio_recording", { id });
}

export function openStudioSession(id: string): Promise<StudioSession> {
  return invoke("open_studio_session", { id });
}

export function saveStudioProject(
  project: StudioProject,
  version = false,
): Promise<StudioVersion[]> {
  return invoke("save_studio_project", { project, version });
}

export function restoreStudioVersion(
  recordingId: string,
  versionId: number,
): Promise<StudioProject> {
  return invoke("restore_studio_version", { recordingId, versionId });
}

export function probeStudioPath(path: string): Promise<MediaProbe> {
  return invoke("probe_studio_path", { path });
}

export function studioWaveform(path: string): Promise<number[]> {
  return invoke("studio_waveform", { path });
}

export function studioProxy(path: string): Promise<string> {
  return invoke("studio_proxy", { path });
}

export function studioCaptions(path: string): Promise<Caption[]> {
  return invoke("studio_captions", { path });
}

export function exportStudioProject(project: StudioProject): Promise<Recording> {
  return invoke("export_studio_project", { project });
}

export function importStudioMedia(path: string): Promise<Recording> {
  return invoke("import_studio_media", { path });
}

export async function chooseMediaFile(): Promise<string | null> {
  const selected = await open({
    multiple: false,
    title: "Add media to the timeline",
    filters: [
      {
        name: "Media",
        extensions: ["mp4", "mov", "m4v", "webm", "mkv", "wav", "mp3", "aac", "m4a"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseLutFile(): Promise<string | null> {
  const selected = await open({
    multiple: false,
    title: "Choose a LUT",
    filters: [{ name: "LUT", extensions: ["cube"] }],
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseSaveFolder(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Choose where Paroom saves recordings",
  });
  return typeof selected === "string" ? selected : null;
}
