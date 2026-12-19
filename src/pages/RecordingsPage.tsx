import { useEffect, useState } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { RecordingRow } from "@/components/library/RecordingRow";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useLibraryStore } from "@/store/library-store";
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
  const [draft, setDraft] = useState(search);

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
        description="Open a recording, or delete it and its video file from this computer."
      />

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_8rem]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="recordings-search">Search</Label>
          <Input
            id="recordings-search"
            value={draft}
            placeholder="Title"
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="recordings-sort">Sort</Label>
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
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="recordings-direction">Order</Label>
          <Select
            id="recordings-direction"
            value={direction}
            onChange={(event) => setDirection(event.target.value as SortDirection)}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </Select>
        </div>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">Loading recordings…</p> : null}

      {!loading && !error && recordings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
          {search
            ? "No recordings match that search."
            : "No recordings yet. They will appear here after a recording is saved."}
        </div>
      ) : null}

      {recordings.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {recordings.map((recording) => (
            <RecordingRow key={recording.id} recording={recording} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
