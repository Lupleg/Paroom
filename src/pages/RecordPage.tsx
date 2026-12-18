import { useEffect, useRef, useState } from "react";

import { AvatarFrame } from "@/components/camera/AvatarFrame";
import { FacePreview } from "@/components/camera/FacePreview";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useCamera, stopStream } from "@/hooks/use-camera";
import { primeMicrophone } from "@/services/camera";
import {
  beginRecording,
  chooseArea,
  errorMessage,
  inDesktopShell,
  type AreaRect,
  type CaptureMode,
} from "@/services/paroom";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";
import { cn } from "@/utils/cn";

const MODES: Array<{ id: CaptureMode; title: string; detail: string }> = [
  { id: "screen", title: "Full screen", detail: "The whole display" },
  { id: "area", title: "Selected area", detail: "Drag a region" },
  { id: "camera", title: "Camera", detail: "Just your face" },
];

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
  const [mode, setMode] = useState<CaptureMode>("screen");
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
    if (!ready && mode !== "camera") {
      setError(info?.captureDetail ?? "Screen recording is not available on this system yet.");
      return;
    }

    setError(null);
    clearBanner();
    setStarting(true);

    let area: AreaRect | null = null;
    if (mode === "area") {
      try {
        area = await chooseArea();
      } catch (reason) {
        setStarting(false);
        setError(errorMessage(reason));
        return;
      }
      if (!area || !alive.current) {
        setStarting(false);
        return;
      }
    }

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
      await beginRecording({
        mode,
        x: area?.x,
        y: area?.y,
        width: area?.width,
        height: area?.height,
      });
    } catch (reason) {
      setPreviewOn(true);
      setStarting(false);
      setError(errorMessage(reason));
    }
  }

  const startLabel = starting
    ? mode === "area" && countdown === null
      ? "Choose the area…"
      : "Starting…"
    : mode === "screen"
      ? "Record full screen"
      : mode === "area"
        ? "Select an area"
        : "Record camera";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Capture"
        title="New recording"
        description="Choose what to capture. Your face stays in a framed circle you can drag anywhere while recording."
        actions={
          <Button variant="ghost" onClick={() => setPage("home")} disabled={starting}>
            Back
          </Button>
        }
      />

      {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex flex-col items-center gap-6 py-2">
        <AvatarFrame className="size-72">
          <div className="relative h-full w-full">
            {stream ? <FacePreview stream={stream} /> : null}
            {!stream ? (
              <div className="flex h-full items-center px-8 text-center text-sm leading-6 text-white">
                {cameraError ?? "Opening the camera…"}
              </div>
            ) : null}
            {countdown !== null ? (
              <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-6xl font-medium text-white tabular-nums">
                {countdown}
              </div>
            ) : null}
          </div>
        </AvatarFrame>

        <div className="grid w-full max-w-xl grid-cols-3 gap-2" role="radiogroup" aria-label="What to record">
          {MODES.map((item) => {
            const selected = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={starting}
                onClick={() => setMode(item.id)}
                className={cn(
                  "rounded-xl border px-3 py-3 text-left transition-colors",
                  selected
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card hover:bg-accent",
                )}
              >
                <div className="text-sm font-medium">{item.title}</div>
                <div className={cn("mt-1 text-xs", selected ? "text-background/70" : "text-muted-foreground")}>
                  {item.detail}
                </div>
              </button>
            );
          })}
        </div>

        <p className="max-w-md text-center text-sm leading-6 text-muted-foreground">
          {mode === "screen"
            ? "Records the display. Drag the portrait anywhere; it stays on top and is part of the video."
            : mode === "area"
              ? "You draw the region first. The portrait starts inside that region, and you can drag it."
              : "Records only the camera, as a square portrait you can still move around the screen."}
        </p>
        <Button size="lg" onClick={() => void start()} disabled={starting || (!ready && mode !== "camera")}>
          <span className="size-2 rounded-full bg-record" aria-hidden="true" />
          {startLabel}
        </Button>
      </div>
    </div>
  );
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
