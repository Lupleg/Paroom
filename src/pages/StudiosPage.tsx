import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  AudioLines,
  Clapperboard,
  Crop,
  Pause,
  Play,
  Scissors,
  Search,
  Type,
} from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  DESKTOP_REQUIRED,
  errorMessage,
  exportStudioEdit,
  getStudioStatus,
  inDesktopShell,
  listRecordings,
  probeStudioRecording,
} from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore } from "@/store/ui-store";
import type { Recording, RecordingSort, SortDirection } from "@/types/recording";
import type { CropRect, StudioMedia, StudioStatus, StudioTool, TextOverlay } from "@/types/studio";
import { cn } from "@/utils/cn";
import { formatBytes, formatDuration, formatRecordedAt } from "@/utils/format";
import { FULL_CROP, clamp, formatClock, hasStudioEdits, isFullCrop, normalizeCrop } from "@/utils/studio";

const TOOLS: Array<{ id: StudioTool; title: string; detail: string; icon: typeof Type }> = [
  { id: "cut", title: "Cut", detail: "Keep a section", icon: Scissors },
  { id: "crop", title: "Crop", detail: "Trim the frame", icon: Crop },
  { id: "text", title: "Text", detail: "Add a caption", icon: Type },
  { id: "audio", title: "Audio", detail: "Volume and fades", icon: AudioLines },
];

const MIN_CLIP_MS = 200;

export function StudiosPage() {
  const loadDashboard = useLibraryStore((state) => state.loadDashboard);
  const loadLibraryRecordings = useLibraryStore((state) => state.loadRecordings);
  const setBanner = useUiStore((state) => state.setBanner);
  const setPage = useUiStore((state) => state.setPage);
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [media, setMedia] = useState<StudioMedia | null>(null);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [sort, setSort] = useState<RecordingSort>("createdAt");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (draft.trim() !== search) {
        setSearch(draft.trim());
      }
    }, 200);
    return () => window.clearTimeout(timeout);
  }, [draft, search]);

  useEffect(() => {
    if (!inDesktopShell()) {
      setStatus({ ready: false, ffmpegPath: null, detail: DESKTOP_REQUIRED });
      setRecordings([]);
      setError(DESKTOP_REQUIRED);
      setLoading(false);
      return;
    }

    void getStudioStatus()
      .then(setStatus)
      .catch((reason: unknown) => {
        setStatus({ ready: false, ffmpegPath: null, detail: errorMessage(reason) });
      });
  }, []);

  useEffect(() => {
    if (!inDesktopShell()) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    void listRecordings({ search, sort, direction })
      .then((next) => {
        if (!cancelled) {
          setRecordings(next);
          setError(null);
          setLoading(false);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(errorMessage(reason));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [search, sort, direction]);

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
          await Promise.all([
            loadDashboard(),
            loadLibraryRecordings(),
            listRecordings({ search, sort, direction }).then(setRecordings),
          ]);
          setBanner({ text: `Saved ${saved.title}.`, error: false });
          setMedia(null);
        }}
      />
    );
  }

  const ready = status?.ready !== false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Edit"
        title="Studios"
        description="Pick a recording, preview the edit, then export a new MP4. The original stays in the library."
      />

      {status && !status.ready && status.detail !== error ? (
        <p className="text-sm text-destructive">{status.detail}</p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {openError ? <p className="text-sm text-destructive">{openError}</p> : null}

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-soft sm:flex-row sm:flex-wrap">
        <label className="sr-only" htmlFor="studios-search">
          Search
        </label>
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="studios-search"
            className="pl-9"
            value={draft}
            placeholder="Search recordings"
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <label className="sr-only" htmlFor="studios-sort">
          Sort
        </label>
        <Select
          id="studios-sort"
          className="sm:w-40"
          value={sort}
          onChange={(event) => setSort(event.target.value as RecordingSort)}
        >
          <option value="createdAt">Date</option>
          <option value="title">Title</option>
          <option value="duration">Duration</option>
          <option value="fileSize">Size</option>
        </Select>
        <label className="sr-only" htmlFor="studios-direction">
          Order
        </label>
        <Select
          id="studios-direction"
          className="sm:w-40"
          value={direction}
          onChange={(event) => setDirection(event.target.value as SortDirection)}
        >
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </Select>
      </div>

      {loading ? <p className="text-sm text-muted-foreground">Loading recordings…</p> : null}
      {opening ? <p className="text-sm text-muted-foreground">Opening recording…</p> : null}

      {!loading && !error && recordings.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border bg-card/60 px-5 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-foreground">
            <Clapperboard className="size-5" />
          </span>
          <div>
            <p className="text-sm font-medium">
              {search ? "No recordings match that search." : "Nothing to edit yet"}
            </p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {search
                ? "Try another title, or clear the search to see the full library."
                : "Record a video first. Studios edits the files already saved on this computer."}
            </p>
          </div>
          {search ? (
            <Button type="button" variant="outline" onClick={() => setDraft("")}>
              Clear search
            </Button>
          ) : (
            <Button type="button" onClick={() => setPage("record")}>
              <span className="size-2 rounded-full bg-record" aria-hidden="true" />
              Record
            </Button>
          )}
        </div>
      ) : null}

      {recordings.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
          {recordings.map((recording) => (
            <li
              key={recording.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_5rem_auto]"
            >
              <button
                type="button"
                disabled={opening || !ready}
                onClick={() => void openRecording(recording)}
                className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-muted disabled:opacity-50"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
                  <Clapperboard className="size-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{recording.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {formatRecordedAt(recording.createdAt)}
                    {recording.resolution ? ` · ${recording.resolution}` : ""}
                  </span>
                </span>
              </button>
              <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
                {formatDuration(recording.duration)}
              </span>
              <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
                {formatBytes(recording.fileSize)}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={opening || !ready}
                onClick={() => void openRecording(recording)}
              >
                Edit
              </Button>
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
  const setLeaveGuard = useUiStore((state) => state.setLeaveGuard);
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
  const dirty = hasStudioEdits({
    startMs,
    endMs,
    durationMs,
    crop,
    textCount: texts.length,
    volume,
    muted,
    fadeInMs,
    fadeOutMs,
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    video.volume = muted ? 0 : Math.min(1, volume);
  }, [muted, volume]);

  useEffect(() => {
    setLeaveGuard(() => {
      if (exporting) {
        return false;
      }
      if (!dirty) {
        return true;
      }
      return window.confirm("Leave this edit? Unsaved changes will be discarded.");
    });
    return () => setLeaveGuard(null);
  }, [dirty, exporting, setLeaveGuard]);

  function seek(ms: number, clampToClip = true) {
    const video = videoRef.current;
    const next = clampToClip ? clamp(ms, startMs, endMs) : clamp(ms, 0, durationMs);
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
      const now = video.currentTime * 1000;
      if (now >= endMs - 40 || now < startMs) {
        video.currentTime = startMs / 1000;
      }
      await video.play();
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
  }

  function setInToPlayhead() {
    const next = clamp(Math.round(currentMs), 0, Math.max(0, endMs - MIN_CLIP_MS));
    setStartMs(next);
    seek(next);
  }

  function setOutToPlayhead() {
    const next = clamp(Math.round(currentMs), startMs + MIN_CLIP_MS, durationMs);
    setEndMs(next);
    seek(next);
  }

  function requestBack() {
    if (exporting) {
      return;
    }
    if (dirty && !window.confirm("Leave this edit? Unsaved changes will be discarded.")) {
      return;
    }
    onBack();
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
        void togglePlay();
      } else if (event.key === "i" || event.key === "I") {
        setInToPlayhead();
      } else if (event.key === "o" || event.key === "O") {
        setOutToPlayhead();
      } else if (event.key === "Escape") {
        requestBack();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        seek(currentMs - (event.shiftKey ? 1000 : 200));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        seek(currentMs + (event.shiftKey ? 1000 : 200));
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const activeText = texts.find((item) => item.id === selectedText) ?? null;
  const keptMs = Math.max(0, endMs - startMs);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        kicker="Edit"
        title={media.recording.title}
        description="Preview, adjust the tools, then export a new MP4. The original recording stays in the library."
        actions={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={requestBack} disabled={exporting}>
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

      <section className="overflow-hidden rounded-[1.4rem] border border-border bg-card shadow-soft">
        <div ref={stageRef} className="relative bg-black" onPointerDown={placeText}>
          <video
            ref={videoRef}
            src={src}
            className="mx-auto block max-h-[22rem] w-full bg-black object-contain"
            preload="auto"
            playsInline
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              if (video.currentTime < 0.04) {
                video.currentTime = Math.min(0.04, video.duration || 0.04);
              }
            }}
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
            <button
              key={overlay.id}
              type="button"
              className={cn(
                "absolute -translate-x-1/2 -translate-y-1/2 text-center font-medium drop-shadow",
                tool === "text" ? "pointer-events-auto" : "pointer-events-none",
                selectedText === overlay.id && tool === "text"
                  ? "rounded-md ring-2 ring-white/80"
                  : "",
              )}
              style={{
                left: `${overlay.x * 100}%`,
                top: `${overlay.y * 100}%`,
                fontSize: overlay.fontSize * 0.45,
                color: overlay.color,
                opacity: currentMs >= overlay.startMs && currentMs <= overlay.endMs ? 1 : 0.25,
              }}
              onPointerDown={(event) => {
                event.stopPropagation();
                setTool("text");
                setSelectedText(overlay.id);
              }}
            >
              {overlay.text}
            </button>
          ))}
          {tool === "crop" ? (
            <p className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/55 px-3 py-1 text-xs text-white">
              Drag on the video to crop
            </p>
          ) : null}
          {tool === "text" && selectedText ? (
            <p className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/55 px-3 py-1 text-xs text-white">
              Click the video to place the selected text
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <Button type="button" size="icon" variant="outline" onClick={() => void togglePlay()}>
              {playing ? <Pause /> : <Play />}
            </Button>
            <div className="min-w-0 flex-1">
              <TrimTimeline
                durationMs={durationMs}
                startMs={startMs}
                endMs={endMs}
                currentMs={currentMs}
                onSeek={(ms) => seek(ms, false)}
                onStart={(value) => {
                  const next = clamp(value, 0, Math.max(0, endMs - MIN_CLIP_MS));
                  setStartMs(next);
                  if (currentMs < next) {
                    seek(next);
                  }
                }}
                onEnd={(value) => {
                  const next = clamp(value, startMs + MIN_CLIP_MS, durationMs);
                  setEndMs(next);
                  if (currentMs > next) {
                    seek(next);
                  }
                }}
              />
            </div>
            <span className="w-[7.5rem] shrink-0 text-right text-xs tabular-nums text-muted-foreground">
              {formatClock(currentMs)} / {formatClock(durationMs)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={setInToPlayhead}>
              Set start
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={setOutToPlayhead}>
              Set end
            </Button>
            <p className="text-xs text-muted-foreground">
              Space play · I start · O end · Esc back
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-2 sm:grid-cols-4">
        {TOOLS.map((item) => {
          const Icon = item.icon;
          const selected = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              className={cn(
                "flex items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors",
                selected
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card hover:bg-accent",
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-xl",
                  selected ? "bg-background/15" : "bg-muted",
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{item.title}</span>
                <span
                  className={cn(
                    "block truncate text-xs",
                    selected ? "text-background/70" : "text-muted-foreground",
                  )}
                >
                  {item.detail}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
          {tool === "cut" ? (
            <ToolBlock title="Cut" detail="Keep the section between the start and end points.">
              <div className="grid gap-4 sm:grid-cols-2">
                <RangeField
                  label="Start"
                  value={startMs}
                  min={0}
                  max={Math.max(0, endMs - MIN_CLIP_MS)}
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
                  min={startMs + MIN_CLIP_MS}
                  max={durationMs}
                  display={formatClock(endMs)}
                  onChange={(value) => {
                    setEndMs(value);
                    if (currentMs > value) {
                      seek(value);
                    }
                  }}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setStartMs(0);
                  setEndMs(durationMs);
                }}
              >
                Reset cut
              </Button>
            </ToolBlock>
          ) : null}

          {tool === "crop" ? (
            <ToolBlock title="Crop" detail="Drag a rectangle on the video. Only that area is kept.">
              <p className="text-sm text-muted-foreground">
                {isFullCrop(crop)
                  ? "The full frame is kept."
                  : `Keeping ${Math.round(crop.width * 100)}% × ${Math.round(crop.height * 100)}% of the frame.`}
              </p>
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
                <div className="flex flex-wrap gap-2">
                  {texts.map((overlay) => (
                    <button
                      key={overlay.id}
                      type="button"
                      onClick={() => setSelectedText(overlay.id)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-sm",
                        selectedText === overlay.id
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:bg-accent",
                      )}
                    >
                      {overlay.text || "Untitled"}
                    </button>
                  ))}
                </div>
              )}
              {activeText ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
                    Caption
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
                  </label>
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
                      className="h-9 w-12 cursor-pointer rounded-lg border border-border bg-card"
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
                    className="justify-self-start"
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
              <label className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2.5 text-sm">
                Mute
                <input
                  type="checkbox"
                  checked={muted}
                  disabled={!media.probe.hasAudio}
                  onChange={(event) => setMuted(event.target.checked)}
                />
              </label>
              <fieldset disabled={!media.probe.hasAudio || muted} className="grid gap-4 sm:grid-cols-3">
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
        </section>

        <aside className="rounded-2xl border border-border bg-card p-5 shadow-soft">
          <h2 className="text-sm font-medium">Export summary</h2>
          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <SummaryRow label="Length" value={formatClock(keptMs)} />
            <SummaryRow
              label="Cut"
              value={
                startMs === 0 && endMs === durationMs
                  ? "Full recording"
                  : `${formatClock(startMs)} – ${formatClock(endMs)}`
              }
            />
            <SummaryRow label="Crop" value={isFullCrop(crop) ? "Full frame" : "Cropped"} />
            <SummaryRow
              label="Text"
              value={texts.length === 0 ? "None" : `${texts.length} overlay${texts.length === 1 ? "" : "s"}`}
            />
            <SummaryRow
              label="Audio"
              value={
                !media.probe.hasAudio
                  ? "No audio"
                  : muted
                    ? "Muted"
                    : `${Math.round(volume * 100)}%`
              }
            />
          </dl>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            Export writes a new MP4. The original file is unchanged.
          </p>
        </aside>
      </div>
    </div>
  );
}

function TrimTimeline({
  durationMs,
  startMs,
  endMs,
  currentMs,
  onSeek,
  onStart,
  onEnd,
}: {
  durationMs: number;
  startMs: number;
  endMs: number;
  currentMs: number;
  onSeek: (ms: number) => void;
  onStart: (ms: number) => void;
  onEnd: (ms: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<"start" | "end" | "seek" | null>(null);
  const safeDuration = Math.max(durationMs, 1);
  const startPct = (startMs / safeDuration) * 100;
  const endPct = (endMs / safeDuration) * 100;
  const playPct = (clamp(currentMs, 0, durationMs) / safeDuration) * 100;

  function msFromClientX(clientX: number) {
    const bounds = trackRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width === 0) {
      return 0;
    }
    return Math.round(clamp((clientX - bounds.left) / bounds.width, 0, 1) * durationMs);
  }

  function applyDrag(clientX: number) {
    const ms = msFromClientX(clientX);
    if (drag.current === "start") {
      onStart(ms);
    } else if (drag.current === "end") {
      onEnd(ms);
    } else if (drag.current === "seek") {
      onSeek(ms);
    }
  }

  return (
    <div
      ref={trackRef}
      className="relative h-10 cursor-pointer touch-none"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = "seek";
        applyDrag(event.clientX);
      }}
      onPointerMove={(event) => {
        if (!drag.current) {
          return;
        }
        applyDrag(event.clientX);
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
    >
      <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-muted" />
      <div
        className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-foreground"
        style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
      />
      <div
        className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-record"
        style={{ left: `${playPct}%` }}
      />
      <button
        type="button"
        aria-label="Trim start"
        className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground shadow-soft"
        style={{ left: `${startPct}%` }}
        onPointerDown={(event) => {
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = "start";
        }}
        onPointerMove={(event) => {
          if (drag.current === "start") {
            applyDrag(event.clientX);
          }
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      />
      <button
        type="button"
        aria-label="Trim end"
        className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground shadow-soft"
        style={{ left: `${endPct}%` }}
        onPointerDown={(event) => {
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = "end";
        }}
        onPointerMove={(event) => {
          if (drag.current === "end") {
            applyDrag(event.clientX);
          }
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      />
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
    <div className="flex flex-col gap-4">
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

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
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
