import { useEffect, useRef, useState } from "react";

import { FacePreview } from "@/components/camera/FacePreview";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useCamera, stopStream } from "@/hooks/use-camera";
import { primeMicrophone } from "@/services/camera";
import { beginRecording, errorMessage, inDesktopShell } from "@/services/paroom";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";

const POSITIONS: Record<string, string> = {
  "top-left": "top left",
  "top-right": "top right",
  "bottom-left": "bottom left",
  "bottom-right": "bottom right",
};

export function RecordPage() {
  const setPage = useUiStore((state) => state.setPage);
  const clearBanner = useUiStore((state) => state.clearBanner);
  const info = useSettingsStore((state) => state.info);
  const settings = useSettingsStore((state) => state.settings);
  const loadError = useSettingsStore((state) => state.error);
  const ready = info?.captureReady ?? false;
  const banner = useUiStore((state) => state.banner);
  const [previewOn, setPreviewOn] = useState(true);
  const { stream, error: cameraError } = useCamera(previewOn);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (banner?.error) {
      setStarting(false);
      setCountdown(null);
      setPreviewOn(true);
    }
  }, [banner]);

  async function start() {
    if (!inDesktopShell()) {
      setError("Open Paroom in the desktop window to record.");
      return;
    }
    if (!ready) {
      setError(info?.captureDetail ?? "Screen recording is not available on this system yet.");
      return;
    }

    setError(null);
    clearBanner();
    setStarting(true);
    await primeMicrophone();
    const seconds = settings?.countdownSeconds ?? 0;
    for (let remaining = seconds; remaining > 0; remaining -= 1) {
      if (!alive.current) {
        return;
      }
      setCountdown(remaining);
      await delay(1000);
    }
    if (!alive.current) {
      return;
    }
    setCountdown(null);
    stopStream(stream);
    setPreviewOn(false);

    try {
      await beginRecording();
    } catch (reason) {
      setPreviewOn(true);
      setStarting(false);
      setError(errorMessage(reason));
    }
  }

  const position = POSITIONS[settings?.webcamPosition ?? "bottom-right"] ?? "bottom right";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Capture"
        title="New recording"
        description="Your face stays in a circular window on top of the screen. Drag it while you record. The screen recording includes that window."
        actions={
          <Button variant="ghost" onClick={() => setPage("home")} disabled={starting}>
            Back
          </Button>
        }
      />

      {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex flex-col items-center gap-5 py-2">
        <div className="relative size-80 overflow-hidden rounded-full bg-neutral-950 shadow-2xl ring-4 ring-white">
          {stream ? <FacePreview stream={stream} /> : null}
          {!stream ? (
            <div className="flex h-full items-center px-10 text-center text-sm leading-6 text-white">
              {cameraError ?? "Opening the camera…"}
            </div>
          ) : null}
          {countdown !== null ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-6xl font-medium text-white tabular-nums">
              {countdown}
            </div>
          ) : null}
        </div>
        <p className="max-w-md text-center text-sm leading-6 text-muted-foreground">
          The bubble starts at the {position}. macOS will ask for screen recording access the first
          time you start.
        </p>
        <Button size="lg" onClick={() => void start()} disabled={!ready || starting}>
          <span className="size-2 rounded-full bg-record" aria-hidden="true" />
          {starting ? "Starting…" : "Start recording"}
        </Button>
      </div>
    </div>
  );
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
