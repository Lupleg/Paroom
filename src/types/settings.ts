export type Theme = "system" | "light" | "dark";
export type VideoQuality = "standard" | "high" | "maximum";
export type WebcamPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface AppSettings {
  resolution: string;
  frameRate: number;
  videoQuality: VideoQuality;
  saveLocation: string;
  microphoneId: string;
  cameraId: string;
  webcamPosition: WebcamPosition;
  countdownSeconds: number;
  theme: Theme;
}

export type SettingKey =
  | "resolution"
  | "frame_rate"
  | "video_quality"
  | "save_location"
  | "microphone_id"
  | "camera_id"
  | "webcam_position"
  | "countdown_seconds"
  | "theme";

export interface AppInfo {
  name: string;
  version: string;
  identifier: string;
  platform: string;
  arch: string;
  databasePath: string;
  saveLocation: string;
  captureReady: boolean;
  captureBackend: string;
  captureDetail: string;
  audioBackend: string;
  cameraBackend: string;
  encoderBackend: string;
}
