import { useState } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { RecordingRow } from "@/components/library/RecordingRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore } from "@/store/ui-store";
import type { Recording } from "@/types/recording";
import { formatBytes } from "@/utils/format";

export function HomePage() {
  const dashboard = useLibraryStore((state) => state.dashboard);
  const loading = useLibraryStore((state) => state.loadingDashboard);
  const error = useLibraryStore((state) => state.dashboardError);
  const setSearch = useLibraryStore((state) => state.setSearch);
  const setPage = useUiStore((state) => state.setPage);
  const [draft, setDraft] = useState("");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        kicker="Library"
        title="Record on this computer"
        description="Paroom keeps the recording and the file on this machine. There is no account and no upload."
        actions={
          <Button size="lg" onClick={() => setPage("record")}>
            <span className="size-2 rounded-full bg-record" aria-hidden="true" />
            Start recording
          </Button>
        }
      />

      <form
        className="flex max-w-lg gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
          setPage("recordings");
        }}
      >
        <label className="sr-only" htmlFor="library-search">
          Search recordings
        </label>
        <Input
          id="library-search"
          value={draft}
          placeholder="Search recordings"
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading && !dashboard ? (
        <p className="text-sm text-muted-foreground">Loading library…</p>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Recordings" value={dashboard ? String(dashboard.totalRecordings) : "—"} />
        <Stat
          label="Library size"
          value={dashboard ? formatBytes(dashboard.storageBytes) : "—"}
          detail="Sum of saved files"
        />
        <Stat label="Saved to" value={dashboard?.saveLocation ?? "—"} truncate />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium">Recent</h2>
          <Button variant="ghost" size="sm" onClick={() => setPage("recordings")}>
            View all
          </Button>
        </div>
        <RecentList />
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  detail,
  truncate = false,
}: {
  label: string;
  value: string;
  detail?: string;
  truncate?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card px-4 py-4 shadow-soft">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={truncate ? "mt-2 truncate text-sm" : "mt-2 text-2xl font-medium tracking-tight tabular-nums"}
        title={value}
      >
        {value}
      </div>
      {detail ? <div className="mt-1 text-xs text-muted-foreground">{detail}</div> : null}
    </div>
  );
}

const NO_RECORDINGS: Recording[] = [];

function RecentList() {
  const recent = useLibraryStore((state) => state.dashboard?.recent ?? NO_RECORDINGS);
  const error = useLibraryStore((state) => state.dashboardError);

  if (error) {
    return null;
  }

  if (recent.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/60 px-5 py-10 text-sm text-muted-foreground">
        No recordings yet. New recordings will be listed here after they are saved locally.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
      {recent.map((recording) => (
        <RecordingRow key={recording.id} recording={recording} />
      ))}
    </ul>
  );
}
