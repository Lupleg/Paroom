import type { Recording } from "@/types/recording";
import { formatBytes, formatDuration, formatRecordedAt } from "@/utils/format";

export function RecordingRow({ recording }: { recording: Recording }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 px-4 py-3">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{recording.title}</div>
        <div className="truncate text-xs text-muted-foreground">
          {formatRecordedAt(recording.createdAt)}
          {recording.resolution ? ` · ${recording.resolution}` : ""}
        </div>
      </div>
      <span className="text-sm tabular-nums text-muted-foreground">
        {formatDuration(recording.duration)}
      </span>
      <span className="text-sm tabular-nums text-muted-foreground">
        {formatBytes(recording.fileSize)}
      </span>
    </li>
  );
}
