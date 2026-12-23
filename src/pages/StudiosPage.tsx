import { useEffect, useState } from "react";
import { Clapperboard, Pencil, Search, Upload } from "lucide-react";

import { StudioEditor } from "@/components/editor/StudioEditor";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  DESKTOP_REQUIRED,
  chooseMediaFile,
  errorMessage,
  getStudioStatus,
  importStudioMedia,
  inDesktopShell,
  listRecordings,
  openStudioSession,
} from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore } from "@/store/ui-store";
import type { Recording, RecordingSort, SortDirection } from "@/types/recording";
import type { StudioSession, StudioStatus } from "@/types/studio";
import { formatBytes, formatDuration, formatRecordedAt } from "@/utils/format";

export function StudiosPage() {
  const loadDashboard = useLibraryStore((state) => state.loadDashboard);
  const loadLibraryRecordings = useLibraryStore((state) => state.loadRecordings);
  const setBanner = useUiStore((state) => state.setBanner);
  const setPage = useUiStore((state) => state.setPage);
  const studioRecordingId = useUiStore((state) => state.studioRecordingId);
  const setStudioRecordingId = useUiStore((state) => state.setStudioRecordingId);
  const setStudioEditorOpen = useUiStore((state) => state.setStudioEditorOpen);
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [session, setSession] = useState<StudioSession | null>(null);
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
      const next = await openStudioSession(recording.id);
      setSession(next);
    } catch (reason) {
      setOpenError(errorMessage(reason));
    } finally {
      setOpening(false);
    }
  }

  async function openRecordingId(id: string) {
    setOpening(true);
    setOpenError(null);
    try {
      const next = await openStudioSession(id);
      setSession(next);
    } catch (reason) {
      setOpenError(errorMessage(reason));
    } finally {
      setOpening(false);
    }
  }

  async function importVideo() {
    const path = await chooseMediaFile();
    if (!path) {
      return;
    }
    setOpening(true);
    setOpenError(null);
    try {
      const recording = await importStudioMedia(path);
      const next = await listRecordings({ search, sort, direction });
      setRecordings(next);
      await loadLibraryRecordings();
      const sessionNext = await openStudioSession(recording.id);
      setSession(sessionNext);
    } catch (reason) {
      setOpenError(errorMessage(reason));
    } finally {
      setOpening(false);
    }
  }

  useEffect(() => {
    if (!studioRecordingId || !inDesktopShell()) {
      return;
    }
    const id = studioRecordingId;
    setStudioRecordingId(null);
    void openRecordingId(id);
  }, [studioRecordingId, setStudioRecordingId]);

  useEffect(() => {
    setStudioEditorOpen(Boolean(session));
    return () => setStudioEditorOpen(false);
  }, [session, setStudioEditorOpen]);

  if (session) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col">
        <StudioEditor
          session={session}
          ffmpegReady={status?.ready ?? false}
          onBack={() => setSession(null)}
          onExported={async (saved) => {
            await Promise.all([
              loadDashboard(),
              loadLibraryRecordings(),
              listRecordings({ search, sort, direction }).then(setRecordings),
            ]);
            setBanner({ text: `Saved ${saved.title}.`, error: false });
            setSession(null);
          }}
        />
      </div>
    );
  }

  const ready = status?.ready !== false;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-5 overflow-y-auto pt-1">
      <PageHeader
        kicker="Edit"
        title="Studios"
        description="Open a recording or import a video. Export writes a new MP4 and keeps the original."
        actions={
          <Button
            type="button"
            size="icon"
            onClick={() => void importVideo()}
            disabled={opening || !ready}
            aria-label="Import video"
            title="Import video"
          >
            <Upload />
          </Button>
        }
      />

      {status && !status.ready && status.detail !== error ? (
        <p className="text-sm text-destructive">{status.detail}</p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {openError ? <p className="text-sm text-destructive">{openError}</p> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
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
                : "Record a video or import one. Studios edits the files already saved on this computer."}
            </p>
          </div>
          {search ? (
            <Button type="button" variant="outline" onClick={() => setDraft("")}>
              Clear search
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button type="button" onClick={() => setPage("record")}>
                <span className="size-2 rounded-full bg-record" aria-hidden="true" />
                Record
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void importVideo()}
                aria-label="Import video"
                title="Import video"
              >
                <Upload />
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {recordings.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {recordings.map((recording) => (
            <li
              key={recording.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_5rem_auto]"
            >
              <button
                type="button"
                disabled={opening || !ready}
                onClick={() => void openRecording(recording)}
                className="flex min-w-0 items-center gap-3 rounded-xl px-1 py-1 text-left hover:bg-muted disabled:opacity-50"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                  <Clapperboard className="size-4" />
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
                size="icon"
                className="size-9"
                disabled={opening || !ready}
                onClick={() => void openRecording(recording)}
                aria-label={`Edit ${recording.title}`}
                title="Edit"
              >
                <Pencil />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
