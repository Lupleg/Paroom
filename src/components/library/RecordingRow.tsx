import { useState } from "react";

import { Button } from "@/components/ui/button";
import { deleteRecording, errorMessage, openRecording } from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore } from "@/store/ui-store";
import type { Recording } from "@/types/recording";
import { formatBytes, formatDuration, formatRecordedAt } from "@/utils/format";

export function RecordingRow({ recording }: { recording: Recording }) {
  const setBanner = useUiStore((state) => state.setBanner);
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
        className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !deleting) {
            setConfirming(false);
          }
        }}
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">Delete “{recording.title}”?</div>
          <div className="text-xs text-muted-foreground">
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
    <li className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 pr-2">
      <button
        type="button"
        title="Open recording"
        className="min-w-0 px-4 py-3 text-left hover:bg-muted"
        onClick={() => {
          void openRecording(recording.id).catch((error: unknown) => {
            setBanner({ text: errorMessage(error), error: true });
          });
        }}
      >
        <div className="truncate text-sm font-medium">{recording.title}</div>
        <div className="truncate text-xs text-muted-foreground">
          {formatRecordedAt(recording.createdAt)}
          {recording.resolution ? ` · ${recording.resolution}` : ""}
        </div>
      </button>
      <span className="text-sm tabular-nums text-muted-foreground">
        {formatDuration(recording.duration)}
      </span>
      <span className="text-sm tabular-nums text-muted-foreground">
        {formatBytes(recording.fileSize)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Delete ${recording.title}`}
        onClick={() => setConfirming(true)}
      >
        Delete
      </Button>
    </li>
  );
}
