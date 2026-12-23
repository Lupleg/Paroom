import { useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  ArrowLeft,
  Captions,
  Download,
  Gauge,
  MousePointer2,
  Palette,
  Pause,
  Play,
  Plus,
  Scissors,
  SkipBack,
  SkipForward,
  Trash2,
  Type,
  Volume2,
} from "lucide-react";

import { Waveform } from "@/components/editor/Waveform";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  chooseLutFile,
  chooseMediaFile,
  errorMessage,
  exportStudioProject,
  importStudioMedia,
  listRecordings,
  probeStudioPath,
  restoreStudioVersion,
  saveStudioProject,
  studioCaptions,
  studioProxy,
  studioWaveform,
} from "@/services/paroom";
import type { Recording } from "@/types/recording";
import type {
  Clip,
  StudioProject,
  StudioSession,
  StudioTool,
  Title,
} from "@/types/studio";
import { cn } from "@/utils/cn";
import {
  applyAspect,
  clamp,
  clipDurationMs,
  clipEndMs,
  formatClock,
  frameStepMs,
  interpolateTransform,
  rippleDelete,
  sourceTimeMs,
  splitClip,
  timelineDurationMs,
  upsertKeyframe,
} from "@/utils/studio";

const TOOLS: Array<{ id: StudioTool; label: string; icon: typeof MousePointer2 }> = [
  { id: "select", label: "Select", icon: MousePointer2 },
  { id: "razor", label: "Razor", icon: Scissors },
  { id: "text", label: "Titles", icon: Type },
  { id: "audio", label: "Audio", icon: Volume2 },
  { id: "color", label: "Color", icon: Palette },
  { id: "speed", label: "Speed", icon: Gauge },
  { id: "export", label: "Export", icon: Download },
];

export function StudioEditor({
  session,
  ffmpegReady,
  onBack,
  onExported,
}: {
  session: StudioSession;
  ffmpegReady: boolean;
  onBack: () => void;
  onExported: (recording: Recording) => Promise<void>;
}) {
  const [project, setProject] = useState<StudioProject>(session.project);
  const [versions, setVersions] = useState(session.versions);
  const [tool, setTool] = useState<StudioTool>("select");
  const [playheadMs, setPlayheadMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    session.project.clips[0]?.id ?? null,
  );
  const [selectedTitleId, setSelectedTitleId] = useState<string | null>(null);
  const [library, setLibrary] = useState<Recording[]>([]);
  const [waveforms, setWaveforms] = useState<Record<string, number[]>>({});
  const [proxies, setProxies] = useState<Record<string, string>>({});
  const [failedProxies, setFailedProxies] = useState<Record<string, true>>({});
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState("Autosave is on.");
  const [error, setError] = useState<string | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const dirty = useRef(false);
  const durationMs = timelineDurationMs(project);
  const selectedClip = project.clips.find((clip) => clip.id === selectedClipId) ?? null;
  const selectedTitle = project.titles.find((title) => title.id === selectedTitleId) ?? null;
  const frameMs = frameStepMs(project);

  function update(next: StudioProject | ((current: StudioProject) => StudioProject)) {
    dirty.current = true;
    setProject(next);
  }

  useEffect(() => {
    void listRecordings({ search: "", sort: "createdAt", direction: "desc" })
      .then(setLibrary)
      .catch(() => setLibrary([]));
  }, []);

  useEffect(() => {
    const paths = [...new Set(project.clips.map((clip) => clip.sourcePath))];
    for (const path of paths) {
      if (!waveforms[path]) {
        void studioWaveform(path)
          .then((peaks) => setWaveforms((current) => ({ ...current, [path]: peaks })))
          .catch(() => setWaveforms((current) => ({ ...current, [path]: [] })));
      }
      if (project.useProxy && !proxies[path]) {
        void studioProxy(path)
          .then((proxy) => setProxies((current) => ({ ...current, [path]: proxy })))
          .catch(() => undefined);
      }
    }
  }, [project.clips, project.useProxy, proxies, waveforms]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!dirty.current) {
        return;
      }
      setSaving(true);
      void saveStudioProject(project, false)
        .then((next) => {
          dirty.current = false;
          setVersions(next);
          setStatus("Saved on this computer.");
        })
        .catch((reason: unknown) => setError(errorMessage(reason)))
        .finally(() => setSaving(false));
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!dirty.current) {
        return;
      }
      void saveStudioProject(project, true)
        .then(setVersions)
        .catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [project]);

  useEffect(() => {
    if (!playing) {
      return;
    }
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = now - last;
      last = now;
      setPlayheadMs((current) => {
        const next = current + delta;
        if (next >= durationMs) {
          setPlaying(false);
          return durationMs;
        }
        return next;
      });
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [durationMs, playing]);

  useEffect(() => {
    for (const clip of project.clips) {
      const video = videoRefs.current[clip.id];
      if (!video) {
        continue;
      }
      const visible = clipVisibleAt(clip, playheadMs, durationMs);
      const target = sourceTimeMs(clip, playheadMs) / 1000;
      if (Math.abs(video.currentTime - target) > 0.08) {
        video.currentTime = target;
      }
      video.playbackRate = clamp(clip.speed, 0.25, 4);
      video.muted = clip.muted || project.tracks.find((track) => track.id === clip.trackId)?.muted === true;
      video.volume = clamp(clip.volume * project.mix.masterVolume, 0, 1);
      if (playing && visible && !clip.reverse) {
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    }
  }, [durationMs, playheadMs, playing, project]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
      ) {
        return;
      }
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        setPlaying((value) => !value);
      } else if (event.key === "s" || event.key === "S") {
        razorAtPlayhead();
      } else if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedClipId) {
          update((current) => rippleDelete(current, selectedClipId));
          setSelectedClipId(null);
        }
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPlayheadMs((current) => clamp(current - (event.shiftKey ? 1000 : frameMs), 0, durationMs));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setPlayheadMs((current) => clamp(current + (event.shiftKey ? 1000 : frameMs), 0, durationMs));
      } else if (event.key === "k" || event.key === "K") {
        if (selectedClip) {
          updateClip(selectedClip.id, upsertKeyframe(selectedClip, playheadMs));
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function updateClip(id: string, patch: Partial<Clip> | Clip) {
    update((current) => ({
      ...current,
      clips: current.clips.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)),
    }));
  }

  function razorAtPlayhead() {
    const clip =
      selectedClip &&
      playheadMs > selectedClip.timelineStartMs &&
      playheadMs < clipEndMs(selectedClip)
        ? selectedClip
        : project.clips.find(
            (item) => playheadMs > item.timelineStartMs && playheadMs < clipEndMs(item),
          );
    if (!clip) {
      return;
    }
    update((current) => splitClip(current, clip.id, playheadMs));
  }

  async function addLibraryClip(recording: Recording, trackId: string) {
    try {
      const probe = await probeStudioPath(recording.filePath);
      const start = durationMs;
      const clip: Clip = {
        id: `clip-${Date.now()}`,
        trackId,
        recordingId: recording.id,
        sourcePath: recording.filePath,
        timelineStartMs: trackId === "v1" ? start : playheadMs,
        sourceInMs: 0,
        sourceOutMs: probe.durationMs,
        sourceDurationMs: probe.durationMs,
        speed: 1,
        reverse: false,
        volume: trackId === "a2" ? 0.45 : 1,
        muted: false,
        fadeInMs: 0,
        fadeOutMs: 0,
        transform: {
          x: trackId === "v2" ? 0.78 : 0.5,
          y: trackId === "v2" ? 0.78 : 0.5,
          scale: trackId === "v2" ? 0.35 : 1,
          rotation: 0,
          opacity: 1,
        },
        keyframes: [],
        transition: null,
        chroma: null,
        removeBackground: false,
        noiseReduction: false,
        crop: null,
      };
      update((current) => ({ ...current, clips: [...current.clips, clip] }));
      setSelectedClipId(clip.id);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function addExternalMedia(trackId: string) {
    const path = await chooseMediaFile();
    if (!path) {
      return;
    }
    try {
      const recording = await importStudioMedia(path);
      const next = await listRecordings({ search: "", sort: "createdAt", direction: "desc" });
      setLibrary(next);
      await addLibraryClip(recording, trackId);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  function addTitle() {
    const title: Title = {
      id: `title-${Date.now()}`,
      text: "Title",
      x: 0.5,
      y: 0.82,
      fontSize: 42,
      color: "#ffffff",
      fontFamily: session.fonts[0] ?? "Arial",
      shadow: true,
      background: false,
      backgroundColor: "#000000",
      startMs: playheadMs,
      endMs: Math.min(durationMs, playheadMs + 3_000),
      motion: "fade",
    };
    update((current) => ({ ...current, titles: [...current.titles, title] }));
    setSelectedTitleId(title.id);
    setTool("text");
  }

  async function generateCaptions() {
    setStatus("Captioning on this computer…");
    try {
      const captions = await studioCaptions(session.media.filePath);
      update((current) => ({ ...current, captions }));
      setStatus(`Added ${captions.length} captions.`);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function exportEdit() {
    setPlaying(false);
    setExporting(true);
    setError(null);
    try {
      await saveStudioProject(project, true);
      const saved = await exportStudioProject(project);
      await onExported(saved);
    } catch (reason) {
      setError(errorMessage(reason));
      setExporting(false);
    }
  }

  const previewStyle = useMemo(
    () => ({
      aspectRatio: `${project.canvasWidth} / ${project.canvasHeight}`,
    }),
    [project.canvasHeight, project.canvasWidth],
  );

  return (
    <div className="dark flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-3">
        <Button variant="ghost" size="sm" onClick={onBack} disabled={exporting}>
          <ArrowLeft />
          Library
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-medium tracking-tight">{project.title}</h1>
          <p className="truncate text-[11px] text-muted-foreground">
            {saving ? "Saving…" : status}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            void saveStudioProject(project, true).then((next) => {
              setVersions(next);
              setStatus("Version saved.");
            })
          }
        >
          Save
        </Button>
        <Button size="sm" onClick={() => void exportEdit()} disabled={exporting || !ffmpegReady}>
          {exporting ? "Exporting…" : "Export"}
        </Button>
      </header>

      {error || previewError ? (
        <p className="shrink-0 border-b border-border px-3 py-1.5 text-xs text-destructive">
          {error ?? previewError}
        </p>
      ) : null}

      <div className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2">
        {TOOLS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
                tool === item.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {item.label}
            </button>
          );
        })}
        <span className="mx-1 h-4 w-px bg-border" />
        <button
          type="button"
          onClick={razorAtPlayhead}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Scissors className="size-3.5" />
          Split
        </button>
        <button
          type="button"
          disabled={!selectedClipId}
          onClick={() => {
            if (selectedClipId) {
              update((current) => rippleDelete(current, selectedClipId));
              setSelectedClipId(null);
            }
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <Trash2 className="size-3.5" />
          Delete
        </button>
        <button
          type="button"
          onClick={addTitle}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Type className="size-3.5" />
          Title
        </button>
        <button
          type="button"
          onClick={() => void generateCaptions()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Captions className="size-3.5" />
          Captions
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[13.5rem_minmax(0,1fr)_16.5rem] overflow-hidden">
        <aside className="flex min-h-0 flex-col border-r border-border bg-card">
          <div className="flex h-10 shrink-0 items-center justify-between px-3">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Media</h2>
            <button
              type="button"
              onClick={() => void addExternalMedia("v1")}
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Import media"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
          <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2">
            {library.map((recording) => (
              <li key={recording.id} className="group rounded-lg px-2 py-2 hover:bg-muted">
                <p className="truncate text-xs font-medium">{recording.title}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {formatClock(recording.duration)}
                </p>
                <div className="mt-1.5 flex gap-1">
                  <button
                    type="button"
                    className="rounded-md bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                    onClick={() => void addLibraryClip(recording, "v1")}
                  >
                    Video
                  </button>
                  <button
                    type="button"
                    className="rounded-md bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                    onClick={() => void addLibraryClip(recording, "v2")}
                  >
                    B-roll
                  </button>
                  <button
                    type="button"
                    className="rounded-md bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                    onClick={() => void addLibraryClip(recording, "a2")}
                  >
                    Music
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden bg-background">
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black [container-type:size]">
            <div
              className="relative bg-black"
              style={{
                ...previewStyle,
                width: `min(100cqw, calc(100cqh * ${project.canvasWidth} / ${project.canvasHeight}))`,
                height: `min(100cqh, calc(100cqw * ${project.canvasHeight} / ${project.canvasWidth}))`,
              }}
            >
              {project.tracks
                .filter((track) => track.kind !== "audio")
                .flatMap((track) =>
                  project.clips
                    .filter((clip) => clip.trackId === track.id)
                    .map((clip) => {
                      const visible = clipVisibleAt(clip, playheadMs, durationMs);
                      const transform = interpolateTransform(clip, playheadMs);
                      const proxyPath = proxies[clip.sourcePath];
                      const useProxy =
                        project.useProxy && Boolean(proxyPath) && !failedProxies[clip.sourcePath];
                      const src = convertFileSrc(useProxy && proxyPath ? proxyPath : clip.sourcePath);
                      return (
                        <div
                          key={clip.id}
                          className={cn(
                            "absolute inset-0",
                            visible ? "opacity-100" : "pointer-events-none opacity-0",
                          )}
                          style={{
                            opacity: visible ? transform.opacity : 0,
                            transform:
                              transform.x === 0.5 &&
                              transform.y === 0.5 &&
                              transform.scale === 1 &&
                              transform.rotation === 0
                                ? undefined
                                : `translate(${(transform.x - 0.5) * 100}%, ${(transform.y - 0.5) * 100}%) scale(${transform.scale}) rotate(${transform.rotation}deg)`,
                          }}
                        >
                          <video
                            ref={(node) => {
                              videoRefs.current[clip.id] = node;
                            }}
                            src={src}
                            playsInline
                            preload="auto"
                            className="h-full w-full object-contain"
                            style={{ colorScheme: "light" }}
                            onLoadedMetadata={(event) => {
                              const video = event.currentTarget;
                              video.currentTime = sourceTimeMs(clip, playheadMs) / 1000;
                              setPreviewError(null);
                            }}
                            onError={() => {
                              if (useProxy) {
                                setFailedProxies((current) => ({
                                  ...current,
                                  [clip.sourcePath]: true,
                                }));
                                return;
                              }
                              setPreviewError("Paroom could not preview this video.");
                            }}
                          />
                        </div>
                      );
                    }),
                )}
              {project.titles
                .filter((title) => playheadMs >= title.startMs && playheadMs <= title.endMs)
                .map((title) => (
                  <div
                    key={title.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 px-2 text-center font-medium"
                    style={{
                      left: `${title.x * 100}%`,
                      top: `${title.y * 100}%`,
                      color: title.color,
                      fontSize: title.fontSize * 0.45,
                      fontFamily: title.fontFamily,
                      textShadow: title.shadow ? "0 2px 8px rgba(0,0,0,0.7)" : undefined,
                      background: title.background ? title.backgroundColor : undefined,
                    }}
                  >
                    {title.text}
                  </div>
                ))}
              {project.captions
                .filter((caption) => playheadMs >= caption.startMs && playheadMs <= caption.endMs)
                .map((caption) => (
                  <div
                    key={caption.id}
                    className="absolute bottom-6 left-1/2 max-w-[80%] -translate-x-1/2 rounded-md bg-black/70 px-3 py-1 text-center text-sm text-white"
                  >
                    {caption.text}
                  </div>
                ))}
            </div>
          </div>

          <div className="flex h-11 shrink-0 items-center gap-1 border-y border-border px-3">
            <button
              type="button"
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setPlayheadMs(0)}
              aria-label="Go to start"
            >
              <SkipBack className="size-3.5" />
            </button>
            <button
              type="button"
              className="inline-flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            </button>
            <button
              type="button"
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setPlayheadMs((current) => clamp(current + frameMs, 0, durationMs))}
              aria-label="Next frame"
            >
              <SkipForward className="size-3.5" />
            </button>
            <span className="ml-2 text-xs tabular-nums text-muted-foreground">
              {formatClock(playheadMs)} / {formatClock(durationMs)}
            </span>
            <label className="ml-auto flex items-center gap-2 text-[11px] text-muted-foreground">
              Proxy
              <input
                type="checkbox"
                checked={project.useProxy}
                onChange={(event) => update({ ...project, useProxy: event.target.checked })}
              />
            </label>
          </div>

          <Timeline
            project={project}
            playheadMs={playheadMs}
            durationMs={durationMs}
            selectedClipId={selectedClipId}
            waveforms={waveforms}
            razor={tool === "razor"}
            onSeek={setPlayheadMs}
            onSelectClip={setSelectedClipId}
            onMoveClip={(id, start) => updateClip(id, { timelineStartMs: Math.max(0, start) })}
            onSplit={(id, at) => update((current) => splitClip(current, id, at))}
          />
        </section>

        <Inspector
          project={project}
          tool={tool}
          fonts={session.fonts}
          versions={versions}
          selectedClip={selectedClip}
          selectedTitle={selectedTitle}
          playheadMs={playheadMs}
          onProject={update}
          onClip={updateClip}
          onTitle={(id, patch) =>
            update((current) => ({
              ...current,
              titles: current.titles.map((title) => (title.id === id ? { ...title, ...patch } : title)),
            }))
          }
          onRestore={(versionId) =>
            void restoreStudioVersion(project.recordingId, versionId).then((next) => {
              setProject(next);
              setStatus("Restored a saved version.");
            })
          }
        />
      </div>
    </div>
  );
}

function Timeline({
  project,
  playheadMs,
  durationMs,
  selectedClipId,
  waveforms,
  razor,
  onSeek,
  onSelectClip,
  onMoveClip,
  onSplit,
}: {
  project: StudioProject;
  playheadMs: number;
  durationMs: number;
  selectedClipId: string | null;
  waveforms: Record<string, number[]>;
  razor: boolean;
  onSeek: (ms: number) => void;
  onSelectClip: (id: string) => void;
  onMoveClip: (id: string, startMs: number) => void;
  onSplit: (id: string, atMs: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; offset: number } | null>(null);

  function msFromEvent(event: { clientX: number }) {
    const bounds = trackRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width === 0) {
      return 0;
    }
    return Math.round(clamp((event.clientX - bounds.left) / bounds.width, 0, 1) * durationMs);
  }

  return (
    <div className="shrink-0 bg-card px-3 py-2">
      <div className="mb-1 grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2">
        <span />
        <div className="relative h-4 text-[10px] tabular-nums text-muted-foreground">
          {[0, 0.25, 0.5, 0.75, 1].map((mark) => (
            <span
              key={mark}
              className={cn(
                "absolute",
                mark === 0 ? "left-0" : mark === 1 ? "right-0" : "-translate-x-1/2",
              )}
              style={mark === 0 || mark === 1 ? undefined : { left: `${mark * 100}%` }}
            >
              {formatClock(durationMs * mark)}
            </span>
          ))}
        </div>
      </div>
      <div
        ref={trackRef}
        className="relative flex flex-col gap-1"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) {
            onSeek(msFromEvent(event));
          }
        }}
      >
        {project.tracks.map((track) => (
          <div key={track.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2">
            <span className="truncate text-[10px] tracking-wide text-muted-foreground uppercase">
              {track.name}
            </span>
            <div
              className="relative h-9 overflow-hidden rounded-md bg-muted"
              onPointerDown={(event) => onSeek(msFromEvent(event))}
            >
              {project.clips
                .filter((clip) => clip.trackId === track.id)
                .map((clip) => {
                  const left = (clip.timelineStartMs / durationMs) * 100;
                  const width = (clipDurationMs(clip) / durationMs) * 100;
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      className={cn(
                        "absolute top-0.5 bottom-0.5 overflow-hidden rounded-sm px-1.5 text-left text-[10px]",
                        selectedClipId === clip.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-secondary-foreground",
                      )}
                      style={{ left: `${left}%`, width: `${Math.max(width, 1.5)}%` }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        const at = msFromEvent(event);
                        if (razor) {
                          onSplit(clip.id, at);
                          return;
                        }
                        onSelectClip(clip.id);
                        drag.current = { id: clip.id, offset: at - clip.timelineStartMs };
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => {
                        if (!drag.current || drag.current.id !== clip.id) {
                          return;
                        }
                        onMoveClip(clip.id, msFromEvent(event) - drag.current.offset);
                      }}
                      onPointerUp={() => {
                        drag.current = null;
                      }}
                    >
                      <span className="relative z-10 block truncate">
                        {clip.speed !== 1 ? `${clip.speed}x · ` : ""}
                        {clip.reverse ? "Rev · " : ""}
                        {formatClock(clipDurationMs(clip))}
                      </span>
                      <span
                        className={cn(
                          "absolute inset-0",
                          selectedClipId === clip.id ? "text-background/55" : "text-foreground/50",
                        )}
                      >
                        <Waveform peaks={waveforms[clip.sourcePath] ?? []} />
                      </span>
                    </button>
                  );
                })}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-record"
                style={{ left: `${(playheadMs / durationMs) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Inspector({
  project,
  tool,
  fonts,
  versions,
  selectedClip,
  selectedTitle,
  playheadMs,
  onProject,
  onClip,
  onTitle,
  onRestore,
}: {
  project: StudioProject;
  tool: StudioTool;
  fonts: string[];
  versions: Array<{ id: number; createdAt: string }>;
  selectedClip: Clip | null;
  selectedTitle: Title | null;
  playheadMs: number;
  onProject: (project: StudioProject) => void;
  onClip: (id: string, patch: Partial<Clip>) => void;
  onTitle: (id: string, patch: Partial<Title>) => void;
  onRestore: (id: number) => void;
}) {
  return (
    <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto border-l border-border bg-card px-3 py-3">
      <section className="grid gap-2">
        <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Canvas</h2>
        <div className="flex gap-1">
          {(["16:9", "9:16", "1:1"] as const).map((aspect) => (
            <button
              key={aspect}
              type="button"
              className={cn(
                "h-7 flex-1 rounded-md text-xs font-medium",
                project.aspect === aspect
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
              onClick={() => onProject(applyAspect(project, aspect))}
            >
              {aspect}
            </button>
          ))}
        </div>
        <Range
          label="Reframe X"
          value={Math.round(project.focusX * 100)}
          min={0}
          max={100}
          display={`${Math.round(project.focusX * 100)}%`}
          onChange={(value) => onProject({ ...project, focusX: value / 100 })}
        />
        <Range
          label="Reframe Y"
          value={Math.round(project.focusY * 100)}
          min={0}
          max={100}
          display={`${Math.round(project.focusY * 100)}%`}
          onChange={(value) => onProject({ ...project, focusY: value / 100 })}
        />
      </section>

      {selectedClip && tool !== "color" && tool !== "export" && tool !== "text" ? (
        <section className="grid gap-3">
          <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Clip</h2>
          <Range
            label="Source in"
            value={selectedClip.sourceInMs}
            min={0}
            max={selectedClip.sourceOutMs - 80}
            display={formatClock(selectedClip.sourceInMs)}
            onChange={(value) => onClip(selectedClip.id, { sourceInMs: value })}
          />
          <Range
            label="Source out"
            value={selectedClip.sourceOutMs}
            min={selectedClip.sourceInMs + 80}
            max={selectedClip.sourceDurationMs || selectedClip.sourceOutMs}
            display={formatClock(selectedClip.sourceOutMs)}
            onChange={(value) => onClip(selectedClip.id, { sourceOutMs: value })}
          />
          {tool === "speed" && (
            <>
              <Range
                label="Speed"
                value={Math.round(selectedClip.speed * 100)}
                min={25}
                max={400}
                display={`${selectedClip.speed.toFixed(2)}x`}
                onChange={(value) => onClip(selectedClip.id, { speed: value / 100 })}
              />
              <label className="flex items-center justify-between text-sm">
                Reverse
                <input
                  type="checkbox"
                  checked={selectedClip.reverse}
                  onChange={(event) => onClip(selectedClip.id, { reverse: event.target.checked })}
                />
              </label>
            </>
          )}
          {tool === "audio" && (
            <>
              <Range
                label="Volume"
                value={Math.round(selectedClip.volume * 100)}
                min={0}
                max={200}
                display={`${Math.round(selectedClip.volume * 100)}%`}
                onChange={(value) => onClip(selectedClip.id, { volume: value / 100 })}
              />
              <Range
                label="Fade in"
                value={selectedClip.fadeInMs}
                min={0}
                max={3000}
                display={formatClock(selectedClip.fadeInMs)}
                onChange={(value) => onClip(selectedClip.id, { fadeInMs: value })}
              />
              <Range
                label="Fade out"
                value={selectedClip.fadeOutMs}
                min={0}
                max={3000}
                display={formatClock(selectedClip.fadeOutMs)}
                onChange={(value) => onClip(selectedClip.id, { fadeOutMs: value })}
              />
              <label className="flex items-center justify-between text-sm">
                Noise reduction
                <input
                  type="checkbox"
                  checked={selectedClip.noiseReduction}
                  onChange={(event) =>
                    onClip(selectedClip.id, { noiseReduction: event.target.checked })
                  }
                />
              </label>
            </>
          )}
          {tool === "select" || tool === "razor" ? (
            <>
          <Range
            label="Scale"
            value={Math.round(selectedClip.transform.scale * 100)}
            min={10}
            max={300}
            display={`${Math.round(selectedClip.transform.scale * 100)}%`}
            onChange={(value) =>
              onClip(selectedClip.id, {
                transform: { ...selectedClip.transform, scale: value / 100 },
              })
            }
          />
          <Range
            label="Opacity"
            value={Math.round(selectedClip.transform.opacity * 100)}
            min={0}
            max={100}
            display={`${Math.round(selectedClip.transform.opacity * 100)}%`}
            onChange={(value) =>
              onClip(selectedClip.id, {
                transform: { ...selectedClip.transform, opacity: value / 100 },
              })
            }
          />
          <Range
            label="Rotation"
            value={Math.round(selectedClip.transform.rotation)}
            min={-180}
            max={180}
            display={`${Math.round(selectedClip.transform.rotation)}°`}
            onChange={(value) =>
              onClip(selectedClip.id, {
                transform: { ...selectedClip.transform, rotation: value },
              })
            }
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => onClip(selectedClip.id, upsertKeyframe(selectedClip, playheadMs))}
          >
            Add keyframe
          </Button>
          <Select
            value={selectedClip.transition?.kind ?? "cut"}
            onChange={(event) =>
              onClip(selectedClip.id, {
                transition:
                  event.target.value === "cut"
                    ? null
                    : {
                        kind: event.target.value as "dissolve" | "wipe",
                        durationMs: selectedClip.transition?.durationMs ?? 400,
                      },
              })
            }
          >
            <option value="cut">Cut</option>
            <option value="dissolve">Cross dissolve</option>
            <option value="wipe">Wipe</option>
          </Select>
          <label className="flex items-center justify-between text-sm">
            Chroma key
            <input
              type="checkbox"
              checked={Boolean(selectedClip.chroma)}
              onChange={(event) =>
                onClip(selectedClip.id, {
                  chroma: event.target.checked
                    ? { color: "#00ff00", similarity: 0.18, blend: 0.08 }
                    : null,
                })
              }
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            Subject cutout
            <input
              type="checkbox"
              checked={selectedClip.removeBackground}
              onChange={(event) =>
                onClip(selectedClip.id, { removeBackground: event.target.checked })
              }
            />
          </label>
            </>
          ) : null}
        </section>
      ) : null}

      {tool === "audio" ? (
        <section className="grid gap-3">
          <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Mix</h2>
          <label className="flex items-center justify-between text-sm">
            Duck music under speech
            <input
              type="checkbox"
              checked={project.mix.ducking}
              onChange={(event) =>
                onProject({ ...project, mix: { ...project.mix, ducking: event.target.checked } })
              }
            />
          </label>
          <Range
            label="Master"
            value={Math.round(project.mix.masterVolume * 100)}
            min={0}
            max={200}
            display={`${Math.round(project.mix.masterVolume * 100)}%`}
            onChange={(value) =>
              onProject({ ...project, mix: { ...project.mix, masterVolume: value / 100 } })
            }
          />
        </section>
      ) : null}

      {(tool === "text" || selectedTitle) && selectedTitle ? (
        <section className="grid gap-3">
          <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Title</h2>
          <Input
            value={selectedTitle.text}
            maxLength={120}
            onChange={(event) => onTitle(selectedTitle.id, { text: event.target.value })}
          />
          <Select
            value={selectedTitle.fontFamily}
            onChange={(event) => onTitle(selectedTitle.id, { fontFamily: event.target.value })}
          >
            {fonts.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </Select>
          <Range
            label="Size"
            value={selectedTitle.fontSize}
            min={16}
            max={96}
            display={`${selectedTitle.fontSize}px`}
            onChange={(value) => onTitle(selectedTitle.id, { fontSize: value })}
          />
          <label className="flex items-center justify-between text-sm">
            Shadow
            <input
              type="checkbox"
              checked={selectedTitle.shadow}
              onChange={(event) => onTitle(selectedTitle.id, { shadow: event.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            Background
            <input
              type="checkbox"
              checked={selectedTitle.background}
              onChange={(event) => onTitle(selectedTitle.id, { background: event.target.checked })}
            />
          </label>
          <Select
            value={selectedTitle.motion}
            onChange={(event) =>
              onTitle(selectedTitle.id, {
                motion: event.target.value as Title["motion"],
              })
            }
          >
            <option value="none">No motion</option>
            <option value="fade">Fade</option>
            <option value="slide-up">Slide up</option>
            <option value="pop">Pop</option>
          </Select>
        </section>
      ) : null}

      {tool === "color" ? (
        <section className="grid gap-3">
          <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Color</h2>
          <Range
            label="Exposure"
            value={Math.round(project.color.exposure * 100)}
            min={-50}
            max={50}
            display={project.color.exposure.toFixed(2)}
            onChange={(value) =>
              onProject({ ...project, color: { ...project.color, exposure: value / 100 } })
            }
          />
          <Range
            label="Contrast"
            value={Math.round(project.color.contrast * 100)}
            min={40}
            max={200}
            display={project.color.contrast.toFixed(2)}
            onChange={(value) =>
              onProject({ ...project, color: { ...project.color, contrast: value / 100 } })
            }
          />
          <Range
            label="Saturation"
            value={Math.round(project.color.saturation * 100)}
            min={0}
            max={250}
            display={project.color.saturation.toFixed(2)}
            onChange={(value) =>
              onProject({ ...project, color: { ...project.color, saturation: value / 100 } })
            }
          />
          <Range
            label="White balance"
            value={Math.round(project.color.temperature * 100)}
            min={-100}
            max={100}
            display={project.color.temperature.toFixed(2)}
            onChange={(value) =>
              onProject({ ...project, color: { ...project.color, temperature: value / 100 } })
            }
          />
          <Select
            value={project.lut ?? "none"}
            onChange={(event) =>
              onProject({
                ...project,
                lut: event.target.value === "none" ? null : event.target.value,
              })
            }
          >
            <option value="none">No LUT</option>
            <option value="warm">Warm</option>
            <option value="cool">Cool</option>
            <option value="contrast">Contrast</option>
            <option value="mono">Mono</option>
          </Select>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void chooseLutFile().then((path) => {
                if (path) {
                  onProject({ ...project, lut: path });
                }
              })
            }
          >
            Import .cube LUT
          </Button>
        </section>
      ) : null}

      {tool === "export" ? (
        <section className="grid gap-3">
          <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Export</h2>
          <Select
            value={String(project.export.fps)}
            onChange={(event) =>
              onProject({
                ...project,
                export: { ...project.export, fps: Number(event.target.value) },
              })
            }
          >
            <option value="24">24 fps</option>
            <option value="30">30 fps</option>
            <option value="60">60 fps</option>
          </Select>
          <Select
            value={project.export.codec}
            onChange={(event) =>
              onProject({
                ...project,
                export: { ...project.export, codec: event.target.value as "h264" | "h265" },
              })
            }
          >
            <option value="h264">H.264 MP4</option>
            <option value="h265">H.265 MP4</option>
          </Select>
          <Select
            value={`${project.export.width}x${project.export.height}`}
            onChange={(event) => {
              const [width, height] = event.target.value.split("x").map(Number);
              onProject({ ...project, export: { ...project.export, width, height } });
            }}
          >
            <option value="1920x1080">1080p 16:9</option>
            <option value="3840x2160">4K 16:9</option>
            <option value="1080x1920">1080p 9:16</option>
            <option value="1080x1080">1080 square</option>
          </Select>
          <Range
            label="Bitrate"
            value={project.export.bitrateKbps}
            min={2000}
            max={40000}
            display={`${Math.round(project.export.bitrateKbps / 1000)} Mbps`}
            onChange={(value) =>
              onProject({ ...project, export: { ...project.export, bitrateKbps: value } })
            }
          />
        </section>
      ) : null}

      {tool === "text" && project.captions.length > 0 ? (
        <section className="grid gap-2">
          <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Captions</h2>
          {project.captions.map((caption) => (
            <Input
              key={caption.id}
              value={caption.text}
              onChange={(event) =>
                onProject({
                  ...project,
                  captions: project.captions.map((item) =>
                    item.id === caption.id ? { ...item, text: event.target.value } : item,
                  ),
                })
              }
            />
          ))}
        </section>
      ) : null}

      {tool === "export" ? (
      <section className="grid gap-2">
        <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Version history</h2>
        {versions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No versions saved yet.</p>
        ) : (
          versions.map((version) => (
            <button
              key={version.id}
              type="button"
              className="rounded-lg px-2 py-1 text-left text-xs hover:bg-muted"
              onClick={() => onRestore(version.id)}
            >
              {new Date(version.createdAt).toLocaleString()}
            </button>
          ))
        )}
      </section>
      ) : null}
    </aside>
  );
}

function clipVisibleAt(clip: Clip, playheadMs: number, durationMs: number): boolean {
  const end = clipEndMs(clip);
  if (playheadMs >= clip.timelineStartMs && playheadMs < end) {
    return true;
  }
  return playheadMs >= durationMs && end >= durationMs && playheadMs >= clip.timelineStartMs;
}

function Range({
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
    <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
      <span className="flex items-center justify-between gap-3">
        {label}
        <span className="tabular-nums text-muted-foreground">{display}</span>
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
