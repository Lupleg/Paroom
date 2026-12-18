import type { Recording } from "@/types/recording";
import { errorMessage, openRecording } from "@/services/paroom";
import { useUiStore } from "@/store/ui-store";
import { formatBytes, formatDuration, formatRecordedAt } from "@/utils/format";

export function RecordingRow({ recording }: { recording: Recording }) {
  const setBanner = useUiStore((state) => state.setBanner);

  return (
    <li>
      <button
        type="button"
        title="Open recording"
        className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 px-4 py-3 text-left hover:bg-muted"
        onClick={() => {
          void openRecording(recording.id).catch((error: unknown) => {
            setBanner({ text: errorMessage(error), error: true });
          });
        }}
      >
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
      </button>
    </li>
  );
}
