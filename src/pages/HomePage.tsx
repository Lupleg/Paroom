import { useState, type ReactNode } from "react";
import { Clapperboard, Film, FolderOpen, HardDrive, Search, Settings } from "lucide-react";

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
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[2rem] leading-none font-medium tracking-tight">Home</h1>
        <Button size="lg" onClick={() => setPage("record")}>
          <span className="size-2 rounded-full bg-record" aria-hidden="true" />
          Record
        </Button>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ActionTile
          icon={<span className="size-2.5 rounded-full bg-record" aria-hidden="true" />}
          title="Record"
          onClick={() => setPage("record")}
        />
        <ActionTile icon={<Film className="size-5" />} title="Recordings" onClick={() => setPage("recordings")} />
        <ActionTile icon={<Clapperboard className="size-5" />} title="Studios" onClick={() => setPage("studios")} />
        <ActionTile icon={<Settings className="size-5" />} title="Settings" onClick={() => setPage("settings")} />
      </section>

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
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="library-search"
            className="pl-9"
            value={draft}
            placeholder="Search"
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" size="icon" aria-label="Search recordings">
          <Search />
        </Button>
      </form>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading && !dashboard ? <p className="text-sm text-muted-foreground">Loading…</p> : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat
          icon={<Film className="size-5" />}
          label="Recordings"
          value={dashboard ? String(dashboard.totalRecordings) : "—"}
        />
        <Stat
          icon={<HardDrive className="size-5" />}
          label="Size"
          value={dashboard ? formatBytes(dashboard.storageBytes) : "—"}
        />
        <Stat
          icon={<FolderOpen className="size-5" />}
          label="Folder"
          value={dashboard?.saveLocation ?? "—"}
          truncate
        />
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

function ActionTile({
  icon,
  title,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-24 items-center gap-4 rounded-[1.4rem] border border-border bg-card px-5 py-4 text-left shadow-soft transition-colors hover:bg-accent"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
        {icon}
      </span>
      <span className="text-base font-medium tracking-tight">{title}</span>
    </button>
  );
}

function Stat({
  icon,
  label,
  value,
  truncate = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  truncate?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-4 shadow-soft">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
        {icon}
      </span>
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div
          className={truncate ? "mt-1 truncate text-sm" : "mt-1 text-xl font-medium tracking-tight tabular-nums"}
          title={value}
        >
          {value}
        </div>
      </div>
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
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/60 px-5 py-10 text-sm text-muted-foreground">
        <Film className="size-5" />
        No recordings yet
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
