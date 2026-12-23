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
  hasVideo: boolean;
  fps: number;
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

export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export interface Keyframe extends Transform {
  timeMs: number;
}

export interface Transition {
  kind: "cut" | "dissolve" | "wipe";
  durationMs: number;
}

export interface ChromaKey {
  color: string;
  similarity: number;
  blend: number;
}

export interface Track {
  id: string;
  kind: "video" | "overlay" | "audio";
  name: string;
  muted: boolean;
  locked: boolean;
}

export interface Clip {
  id: string;
  trackId: string;
  recordingId: string | null;
  sourcePath: string;
  timelineStartMs: number;
  sourceInMs: number;
  sourceOutMs: number;
  sourceDurationMs?: number;
  speed: number;
  reverse: boolean;
  volume: number;
  muted: boolean;
  fadeInMs: number;
  fadeOutMs: number;
  transform: Transform;
  keyframes: Keyframe[];
  transition: Transition | null;
  chroma: ChromaKey | null;
  removeBackground: boolean;
  noiseReduction: boolean;
  crop: CropRect | null;
}

export interface Title {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  fontFamily: string;
  shadow: boolean;
  background: boolean;
  backgroundColor: string;
  startMs: number;
  endMs: number;
  motion: "none" | "fade" | "slide-up" | "pop";
}

export interface Caption {
  id: string;
  text: string;
  startMs: number;
  endMs: number;
}

export interface ColorGrade {
  exposure: number;
  contrast: number;
  saturation: number;
  temperature: number;
}

export interface Mix {
  ducking: boolean;
  duckAmount: number;
  masterVolume: number;
}

export interface ExportSettings {
  preset: string;
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  codec: "h264" | "h265";
}

export interface StudioProject {
  recordingId: string;
  title: string;
  aspect: "16:9" | "9:16" | "1:1";
  canvasWidth: number;
  canvasHeight: number;
  fps: number;
  focusX: number;
  focusY: number;
  tracks: Track[];
  clips: Clip[];
  titles: Title[];
  captions: Caption[];
  color: ColorGrade;
  lut: string | null;
  mix: Mix;
  export: ExportSettings;
  useProxy: boolean;
}

export interface StudioVersion {
  id: number;
  createdAt: string;
}

export interface StudioSession {
  media: StudioMedia;
  project: StudioProject;
  versions: StudioVersion[];
  fonts: string[];
}

export type StudioTool =
  | "select"
  | "razor"
  | "text"
  | "audio"
  | "color"
  | "speed"
  | "export";

export type AspectPreset = StudioProject["aspect"];
