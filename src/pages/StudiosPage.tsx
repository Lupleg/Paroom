import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { AudioLines, Crop, Pause, Play, Scissors, Type } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DESKTOP_REQUIRED,
  errorMessage,
  exportStudioEdit,
  getStudioStatus,
  inDesktopShell,
  probeStudioRecording,
} from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore } from "@/store/ui-store";
import type { Recording } from "@/types/recording";
import type { CropRect, StudioMedia, StudioStatus, StudioTool, TextOverlay } from "@/types/studio";
import { cn } from "@/utils/cn";
import { formatDuration, formatRecordedAt } from "@/utils/format";
import { FULL_CROP, clamp, formatClock, isFullCrop, normalizeCrop } from "@/utils/studio";

const TOOLS: Array<{ id: StudioTool; title: string; icon: typeof Type }> = [
  { id: "cut", title: "Cut", icon: Scissors },
  { id: "crop", title: "Crop", icon: Crop },
  { id: "text", title: "Text", icon: Type },
  { id: "audio", title: "Audio", icon: AudioLines },
];

export function StudiosPage() {
  const recordings = useLibraryStore((state) => state.recordings);
  const loading = useLibraryStore((state) => state.loadingRecordings);
  const error = useLibraryStore((state) => state.recordingsError);
  const loadRecordings = useLibraryStore((state) => state.loadRecordings);
  const loadDashboard = useLibraryStore((state) => state.loadDashboard);
  const setBanner = useUiStore((state) => state.setBanner);
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [media, setMedia] = useState<StudioMedia | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  useEffect(() => {
    void loadRecordings();
    if (!inDesktopShell()) {
      setStatus({ ready: false, ffmpegPath: null, detail: DESKTOP_REQUIRED });
      return;
    }
    void getStudioStatus()
      .then(setStatus)
      .catch((reason: unknown) => {
        setStatus({ ready: false, ffmpegPath: null, detail: errorMessage(reason) });
      });
  }, [loadRecordings]);

  async function openRecording(recording: Recording) {
    setOpening(true);
    setOpenError(null);
    try {
      const next = await probeStudioRecording(recording.id);
      setMedia(next);
    } catch (reason) {
      setOpenError(errorMessage(reason));
    } finally {
      setOpening(false);
    }
  }

  if (media) {
    return (
      <StudioEditor
        media={media}
        ffmpegReady={status?.ready ?? false}
        onBack={() => setMedia(null)}
        onExported={async (saved) => {
          await Promise.all([loadDashboard(), loadRecordings()]);
          setBanner({ text: `Saved ${saved.title}.`, error: false });
          setMedia(null);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Edit"
        title="Studios"
        description="Cut, crop, add text, and adjust audio. Paroom saves a new MP4 and keeps the original recording."
      />

      {status && !status.ready && status.detail !== error ? (
        <p className="text-sm text-destructive">{status.detail}</p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {openError ? <p className="text-sm text-destructive">{openError}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">Loading recordings…</p> : null}
      {opening ? <p className="text-sm text-muted-foreground">Opening recording…</p> : null}

      {!loading && !error && recordings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-5 py-10 text-sm text-muted-foreground">
          Record something first. Studios edits the videos already saved on this computer.
        </div>
      ) : null}

      {recordings.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
          {recordings.map((recording) => (
            <li key={recording.id}>
              <button
                type="button"
                disabled={opening || status?.ready === false}
                onClick={() => void openRecording(recording)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-muted disabled:opacity-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{recording.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {formatRecordedAt(recording.createdAt)}
                    {recording.resolution ? ` · ${recording.resolution}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  {formatDuration(recording.duration)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function StudioEditor({
  media,
  ffmpegReady,
  onBack,
  onExported,
}: {
  media: StudioMedia;
  ffmpegReady: boolean;
  onBack: () => void;
  onExported: (recording: Recording) => Promise<void>;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<StudioTool>("cut");
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [startMs, setStartMs] = useState(0);
  const [endMs, setEndMs] = useState(media.probe.durationMs);
  const [crop, setCrop] = useState<CropRect>(FULL_CROP);
  const [texts, setTexts] = useState<TextOverlay[]>([]);
  const [selectedText, setSelectedText] = useState<string | null>(null);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [fadeInMs, setFadeInMs] = useState(0);
  const [fadeOutMs, setFadeOutMs] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const src = useMemo(() => convertFileSrc(media.filePath), [media.filePath]);
  const durationMs = media.probe.durationMs;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    video.volume = muted ? 0 : Math.min(1, volume);
  }, [muted, volume]);

  function seek(ms: number) {
    const video = videoRef.current;
    const next = clamp(ms, startMs, endMs);
    setCurrentMs(next);
    if (video) {
      video.currentTime = next / 1000;
    }
  }

  async function togglePlay() {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    if (video.paused) {
      if (video.currentTime * 1000 >= endMs - 40) {
        video.currentTime = startMs / 1000;
      }
      await video.play();
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
  }

  function addText() {
    const overlay: TextOverlay = {
      id: `text-${Date.now()}`,
      text: "Title",
      x: 0.5,
      y: 0.82,
      fontSize: 36,
      color: "#ffffff",
      startMs,
      endMs,
    };
    setTexts((current) => [...current, overlay].slice(0, 8));
    setSelectedText(overlay.id);
    setTool("text");
  }

  function placeText(event: PointerEvent<HTMLDivElement>) {
    if (tool !== "text" || !selectedText || !stageRef.current) {
      return;
    }
    const bounds = stageRef.current.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0.05, 0.95);
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0.05, 0.95);
    setTexts((current) =>
      current.map((item) => (item.id === selectedText ? { ...item, x, y } : item)),
    );
  }

  async function exportEdit() {
    videoRef.current?.pause();
    setPlaying(false);
    setExporting(true);
    setError(null);
    try {
      const saved = await exportStudioEdit({
        recordingId: media.recording.id,
        startMs,
        endMs,
        crop: isFullCrop(crop) ? null : crop,
        texts: texts.map(({ id: _id, ...overlay }) => overlay),
        audio: { volume, muted, fadeInMs, fadeOutMs },
      });
      await onExported(saved);
    } catch (reason) {
      setError(errorMessage(reason));
      setExporting(false);
    }
  }

  const activeText = texts.find((item) => item.id === selectedText) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Edit"
        title={media.recording.title}
        description="Preview the cut, then export a new MP4. The original recording stays in the library."
        actions={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onBack} disabled={exporting}>
              Back
            </Button>
            <Button onClick={() => void exportEdit()} disabled={exporting || !ffmpegReady}>
              {exporting ? "Exporting…" : "Export MP4"}
            </Button>
          </div>
        }
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {previewError ? <p className="text-sm text-destructive">{previewError}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="overflow-hidden rounded-[1.4rem] border border-border bg-card shadow-soft">
          <div
            ref={stageRef}
            className="relative bg-black"
            onPointerDown={placeText}
          >
            <video
              ref={videoRef}
              src={src}
              className="max-h-[28rem] w-full bg-black"
              preload="metadata"
              playsInline
              onError={() =>
                setPreviewError("Paroom could not preview this recording in the editor.")
              }
              onTimeUpdate={(event) => {
                const ms = event.currentTarget.currentTime * 1000;
                setCurrentMs(ms);
                if (ms >= endMs) {
                  event.currentTarget.pause();
                  setPlaying(false);
                  seek(endMs);
                }
              }}
              onPause={() => setPlaying(false)}
              onPlay={() => setPlaying(true)}
            />
            {tool === "crop" || !isFullCrop(crop) ? (
              <CropOverlay crop={crop} onChange={setCrop} enabled={tool === "crop"} />
            ) : null}
            {texts.map((overlay) => (
              <span
                key={overlay.id}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center font-medium text-white drop-shadow"
                style={{
                  left: `${overlay.x * 100}%`,
                  top: `${overlay.y * 100}%`,
                  fontSize: overlay.fontSize * 0.45,
                  color: overlay.color,
                  opacity: currentMs >= overlay.startMs && currentMs <= overlay.endMs ? 1 : 0.25,
                }}
              >
                {overlay.text}
              </span>
            ))}
          </div>
          <div className="flex flex-col gap-3 px-4 py-4">
            <div className="flex items-center gap-3">
              <Button type="button" size="icon" variant="outline" onClick={() => void togglePlay()}>
                {playing ? <Pause /> : <Play />}
              </Button>
              <input
                type="range"
                min={startMs}
                max={endMs}
                value={clamp(currentMs, startMs, endMs)}
                onChange={(event) => seek(Number(event.target.value))}
                className="w-full"
              />
              <span className="w-24 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                {formatClock(currentMs)} / {formatClock(endMs - startMs)}
              </span>
            </div>
          </div>
        </section>

        <aside className="flex flex-col gap-3">
          <div className="grid grid-cols-4 gap-2">
            {TOOLS.map((item) => {
              const Icon = item.icon;
              const selected = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-xs font-medium",
                    selected
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card hover:bg-accent",
                  )}
                >
                  <Icon className="size-4" />
                  {item.title}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
            {tool === "cut" ? (
              <ToolBlock title="Cut" detail="Keep the section between the start and end points.">
                <RangeField
                  label="Start"
                  value={startMs}
                  min={0}
                  max={Math.max(0, endMs - 200)}
                  display={formatClock(startMs)}
                  onChange={(value) => {
                    setStartMs(value);
                    if (currentMs < value) {
                      seek(value);
                    }
                  }}
                />
                <RangeField
                  label="End"
                  value={endMs}
                  min={startMs + 200}
                  max={durationMs}
                  display={formatClock(endMs)}
                  onChange={setEndMs}
                />
              </ToolBlock>
            ) : null}

            {tool === "crop" ? (
              <ToolBlock title="Crop" detail="Drag the frame on the video to keep only that area.">
                <Button type="button" variant="outline" size="sm" onClick={() => setCrop(FULL_CROP)}>
                  Reset crop
                </Button>
              </ToolBlock>
            ) : null}

            {tool === "text" ? (
              <ToolBlock title="Text" detail="Add a caption, then click the video to place it.">
                <Button type="button" variant="outline" size="sm" onClick={addText}>
                  Add text
                </Button>
                {texts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No text overlays yet.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {texts.map((overlay) => (
                      <button
                        key={overlay.id}
                        type="button"
                        onClick={() => setSelectedText(overlay.id)}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-left text-sm",
                          selectedText === overlay.id
                            ? "border-foreground"
                            : "border-border hover:bg-accent",
                        )}
                      >
                        {overlay.text}
                      </button>
                    ))}
                  </div>
                )}
                {activeText ? (
                  <div className="flex flex-col gap-3">
                    <Input
                      value={activeText.text}
                      maxLength={120}
                      onChange={(event) =>
                        setTexts((current) =>
                          current.map((item) =>
                            item.id === activeText.id ? { ...item, text: event.target.value } : item,
                          ),
                        )
                      }
                    />
                    <RangeField
                      label="Size"
                      value={activeText.fontSize}
                      min={16}
                      max={96}
                      display={`${activeText.fontSize}px`}
                      onChange={(value) =>
                        setTexts((current) =>
                          current.map((item) =>
                            item.id === activeText.id ? { ...item, fontSize: value } : item,
                          ),
                        )
                      }
                    />
                    <label className="flex items-center justify-between gap-3 text-sm">
                      Color
                      <input
                        type="color"
                        value={activeText.color}
                        onChange={(event) =>
                          setTexts((current) =>
                            current.map((item) =>
                              item.id === activeText.id
                                ? { ...item, color: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                    </label>
                    <RangeField
                      label="Show from"
                      value={activeText.startMs}
                      min={startMs}
                      max={activeText.endMs - 80}
                      display={formatClock(activeText.startMs)}
                      onChange={(value) =>
                        setTexts((current) =>
                          current.map((item) =>
                            item.id === activeText.id ? { ...item, startMs: value } : item,
                          ),
                        )
                      }
                    />
                    <RangeField
                      label="Show until"
                      value={activeText.endMs}
                      min={activeText.startMs + 80}
                      max={endMs}
                      display={formatClock(activeText.endMs)}
                      onChange={(value) =>
                        setTexts((current) =>
                          current.map((item) =>
                            item.id === activeText.id ? { ...item, endMs: value } : item,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setTexts((current) => current.filter((item) => item.id !== activeText.id));
                        setSelectedText(null);
                      }}
                    >
                      Remove text
                    </Button>
                  </div>
                ) : null}
              </ToolBlock>
            ) : null}

            {tool === "audio" ? (
              <ToolBlock
                title="Audio"
                detail={
                  media.probe.hasAudio
                    ? "Change volume, mute the track, or fade the clip."
                    : "This recording has no audio track."
                }
              >
                <label className="flex items-center justify-between gap-3 text-sm">
                  Mute
                  <input
                    type="checkbox"
                    checked={muted}
                    disabled={!media.probe.hasAudio}
                    onChange={(event) => setMuted(event.target.checked)}
                  />
                </label>
                <fieldset disabled={!media.probe.hasAudio || muted} className="flex flex-col gap-3">
                  <RangeField
                    label="Volume"
                    value={Math.round(volume * 100)}
                    min={0}
                    max={200}
                    display={`${Math.round(volume * 100)}%`}
                    onChange={(value) => setVolume(value / 100)}
                  />
                  <RangeField
                    label="Fade in"
                    value={fadeInMs}
                    min={0}
                    max={3000}
                    display={formatClock(fadeInMs)}
                    onChange={setFadeInMs}
                  />
                  <RangeField
                    label="Fade out"
                    value={fadeOutMs}
                    min={0}
                    max={3000}
                    display={formatClock(fadeOutMs)}
                    onChange={setFadeOutMs}
                  />
                </fieldset>
              </ToolBlock>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}

function ToolBlock({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
      {children}
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="flex items-center justify-between gap-3">
        {label}
        <span className="text-xs tabular-nums text-muted-foreground">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={Math.max(min, max)}
        value={clamp(value, min, Math.max(min, max))}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function CropOverlay({
  crop,
  enabled,
  onChange,
}: {
  crop: CropRect;
  enabled: boolean;
  onChange: (crop: CropRect) => void;
}) {
  const drag = useRef<{ x: number; y: number } | null>(null);

  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp((event.clientX - bounds.left) / bounds.width, 0, 1),
      y: clamp((event.clientY - bounds.top) / bounds.height, 0, 1),
    };
  }

  return (
    <div
      className={cn("absolute inset-0", enabled ? "cursor-crosshair" : "pointer-events-none")}
      onPointerDown={(event) => {
        if (!enabled) {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = point(event);
      }}
      onPointerMove={(event) => {
        if (!enabled || !drag.current) {
          return;
        }
        const next = point(event);
        onChange(
          normalizeCrop({
            x: Math.min(drag.current.x, next.x),
            y: Math.min(drag.current.y, next.y),
            width: Math.abs(next.x - drag.current.x),
            height: Math.abs(next.y - drag.current.y),
          }),
        );
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
    >
      <div className="absolute inset-x-0 top-0 bg-black/40" style={{ height: `${crop.y * 100}%` }} />
      <div
        className="absolute inset-x-0 bottom-0 bg-black/40"
        style={{ height: `${(1 - crop.y - crop.height) * 100}%` }}
      />
      <div
        className="absolute bg-black/40"
        style={{
          top: `${crop.y * 100}%`,
          left: 0,
          width: `${crop.x * 100}%`,
          height: `${crop.height * 100}%`,
        }}
      />
      <div
        className="absolute bg-black/40"
        style={{
          top: `${crop.y * 100}%`,
          right: 0,
          width: `${(1 - crop.x - crop.width) * 100}%`,
          height: `${crop.height * 100}%`,
        }}
      />
      <div
        className="absolute border-2 border-white"
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.width * 100}%`,
          height: `${crop.height * 100}%`,
        }}
      />
    </div>
  );
}
