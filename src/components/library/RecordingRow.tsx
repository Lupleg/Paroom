import { useState } from "react";
import { Pencil, Play, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { deleteRecording, errorMessage, openRecording } from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore } from "@/store/ui-store";
import type { Recording } from "@/types/recording";
import { formatBytes, formatDuration, formatRecordedAt } from "@/utils/format";

export function RecordingRow({ recording }: { recording: Recording }) {
  const setBanner = useUiStore((state) => state.setBanner);
  const setPage = useUiStore((state) => state.setPage);
  const setStudioRecordingId = useUiStore((state) => state.setStudioRecordingId);
  const loadDashboard = useLibraryStore((state) => state.loadDashboard);
  const loadRecordings = useLibraryStore((state) => state.loadRecordings);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    setDeleting(true);
    try {
      await deleteRecording(recording.id);
      setConfirming(false);
      setDeleting(false);
      await Promise.all([loadDashboard(), loadRecordings()]);
      setBanner({ text: `Deleted ${recording.title}.`, error: false });
    } catch (error) {
      setDeleting(false);
      setBanner({ text: errorMessage(error), error: true });
    }
  }

  if (confirming) {
    return (
      <li
        className="flex flex-col gap-3 bg-muted/50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !deleting) {
            setConfirming(false);
          }
        }}
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">Delete “{recording.title}”?</div>
          <div className="mt-1 text-xs text-muted-foreground">
            This removes the video file from this computer.
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            autoFocus
            disabled={deleting}
            onClick={() => setConfirming(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deleting}
            onClick={() => {
              void remove();
            }}
          >
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_5rem_auto]">
      <button
        type="button"
        title="Open recording"
        className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-muted"
        onClick={() => {
          void openRecording(recording.id).catch((error: unknown) => {
            setBanner({ text: errorMessage(error), error: true });
          });
        }}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
          <Play className="size-3.5 fill-current" />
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
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-9"
          aria-label={`Edit ${recording.title}`}
          title="Edit"
          onClick={() => {
            setStudioRecordingId(recording.id);
            setPage("studios");
          }}
        >
          <Pencil />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground hover:text-destructive"
          aria-label={`Delete ${recording.title}`}
          onClick={() => setConfirming(true)}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}
