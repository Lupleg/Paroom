import type { Recording } from "@/types/recording";

export interface StudioStatus {
  ready: boolean;
  ffmpegPath: string | null;
  detail: string;
}

export interface MediaProbe {
  durationMs: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface StudioMedia {
  recording: Recording;
  probe: MediaProbe;
  filePath: string;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextOverlay {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  startMs: number;
  endMs: number;
}

export interface AudioEdit {
  volume: number;
  muted: boolean;
  fadeInMs: number;
  fadeOutMs: number;
}

export interface EditRequest {
  recordingId: string;
  startMs: number;
  endMs: number;
  crop: CropRect | null;
  texts: Array<Omit<TextOverlay, "id">>;
  audio: AudioEdit;
}

export type StudioTool = "cut" | "crop" | "text" | "audio";
