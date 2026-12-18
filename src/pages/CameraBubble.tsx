import { useEffect, useState } from "react";

import { FacePreview } from "@/components/camera/FacePreview";
import { useCamera } from "@/hooks/use-camera";
import { errorMessage, inDesktopShell, stopRecording } from "@/services/paroom";
import { formatDuration } from "@/utils/format";

export function CameraBubble() {
  const { stream, error } = useCamera(true);
  const [elapsed, setElapsed] = useState(0);
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Date.now() - started);
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  async function stop() {
    if (stopping) {
      return;
    }
    setStopping(true);
    setStopError(null);
    try {
      await stopRecording();
    } catch (reason) {
      setStopping(false);
      setStopError(errorMessage(reason));
    }
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-transparent">
      <div
        data-tauri-drag-region
        className="relative size-[300px] overflow-hidden rounded-full bg-neutral-950 shadow-[0_16px_40px_rgba(0,0,0,0.38)] ring-[5px] ring-white"
      >
        {stream ? <FacePreview stream={stream} /> : null}
        {!stream ? (
          <div className="flex h-full items-center px-8 text-center text-sm leading-5 text-white">
            {error ?? "Opening the camera…"}
          </div>
        ) : null}
        <div
          data-tauri-drag-region
          className="pointer-events-none absolute inset-x-0 top-4 flex justify-center"
        >
          <div className="flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white tabular-nums">
            <span className="size-1.5 rounded-full bg-record" />
            {formatDuration(elapsed)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void stop()}
          disabled={stopping || !inDesktopShell()}
          className="absolute bottom-5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/75 px-4 py-1.5 text-sm font-medium text-white hover:bg-black disabled:opacity-60"
        >
          {stopping ? "Saving…" : "Stop"}
        </button>
        {stopError ? (
          <p className="absolute inset-x-6 bottom-14 text-center text-xs leading-4 text-white">{stopError}</p>
        ) : null}
      </div>
    </div>
  );
}
