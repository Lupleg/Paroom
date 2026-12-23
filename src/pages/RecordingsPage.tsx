import { useEffect, useState } from "react";
import { Upload } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { RecordingRow } from "@/components/library/RecordingRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  chooseMediaFile,
  errorMessage,
  importStudioMedia,
} from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore } from "@/store/ui-store";
import type { RecordingSort, SortDirection } from "@/types/recording";

export function RecordingsPage() {
  const recordings = useLibraryStore((state) => state.recordings);
  const loading = useLibraryStore((state) => state.loadingRecordings);
  const error = useLibraryStore((state) => state.recordingsError);
  const search = useLibraryStore((state) => state.search);
  const sort = useLibraryStore((state) => state.sort);
  const direction = useLibraryStore((state) => state.direction);
  const setSearch = useLibraryStore((state) => state.setSearch);
  const setSort = useLibraryStore((state) => state.setSort);
  const setDirection = useLibraryStore((state) => state.setDirection);
  const loadRecordings = useLibraryStore((state) => state.loadRecordings);
  const loadDashboard = useLibraryStore((state) => state.loadDashboard);
  const setBanner = useUiStore((state) => state.setBanner);
  const setPage = useUiStore((state) => state.setPage);
  const setStudioRecordingId = useUiStore((state) => state.setStudioRecordingId);
  const [draft, setDraft] = useState(search);
  const [importing, setImporting] = useState(false);

  async function importVideo() {
    const path = await chooseMediaFile();
    if (!path) {
      return;
    }
    setImporting(true);
    try {
      const recording = await importStudioMedia(path);
      await Promise.all([loadDashboard(), loadRecordings()]);
      setStudioRecordingId(recording.id);
      setPage("studios");
    } catch (reason) {
      setBanner({ text: errorMessage(reason), error: true });
    } finally {
      setImporting(false);
    }
  }

  useEffect(() => {
    setDraft(search);
  }, [search]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (draft.trim() !== search) {
        setSearch(draft.trim());
      }
    }, 200);
    return () => window.clearTimeout(timeout);
  }, [draft, search, setSearch]);

  useEffect(() => {
    void loadRecordings();
  }, [loadRecordings, search, sort, direction]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Library"
        title="Recordings"
        description="Open a recording, edit it in Studios, import a video, or delete it from this computer."
        actions={
          <Button
            type="button"
            size="icon"
            onClick={() => void importVideo()}
            disabled={importing}
            aria-label={importing ? "Importing video" : "Import video"}
            title={importing ? "Importing video" : "Import video"}
          >
            <Upload />
          </Button>
        }
      />

      <div className="grid gap-3 rounded-2xl border border-border bg-card p-3 shadow-soft sm:grid-cols-[minmax(0,1fr)_10rem_9rem]">
        <label className="sr-only" htmlFor="recordings-search">
          Search
        </label>
        <Input
          id="recordings-search"
          value={draft}
          placeholder="Search by title"
          onChange={(event) => setDraft(event.target.value)}
        />
        <label className="sr-only" htmlFor="recordings-sort">
          Sort
        </label>
        <Select
          id="recordings-sort"
          value={sort}
          onChange={(event) => setSort(event.target.value as RecordingSort)}
        >
          <option value="createdAt">Date</option>
          <option value="title">Title</option>
          <option value="duration">Duration</option>
          <option value="fileSize">Size</option>
        </Select>
        <label className="sr-only" htmlFor="recordings-direction">
          Order
        </label>
        <Select
          id="recordings-direction"
          value={direction}
          onChange={(event) => setDirection(event.target.value as SortDirection)}
        >
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </Select>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">Loading recordings…</p> : null}

      {!loading && !error && recordings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-5 py-10 text-sm text-muted-foreground">
          {search
            ? "No recordings match that search."
            : "No recordings yet. They will appear here after a recording is saved."}
        </div>
      ) : null}

      {recordings.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
          {recordings.map((recording) => (
            <RecordingRow key={recording.id} recording={recording} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
