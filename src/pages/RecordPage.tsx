import { useEffect, useRef, useState } from "react";
import { Crop, Monitor, UserRound } from "lucide-react";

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

const MODES: Array<{
  id: CaptureMode;
  title: string;
  detail: string;
  icon: typeof Monitor;
}> = [
  { id: "screen", title: "Full screen", detail: "The whole display", icon: Monitor },
  { id: "area", title: "Selected area", detail: "Drag a region", icon: Crop },
  { id: "camera", title: "Camera", detail: "Just your face", icon: UserRound },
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
        description="Choose what to capture. Your face stays in a framed circle you can drag while recording."
        actions={
          <Button variant="ghost" onClick={() => setPage("home")} disabled={starting}>
            Back
          </Button>
        }
      />

      {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="grid items-center gap-6 rounded-[1.6rem] border border-border bg-card p-5 shadow-soft min-[900px]:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] min-[900px]:gap-8 min-[900px]:p-8">
        <div className="flex justify-center">
          <AvatarFrame className="size-48 sm:size-60 min-[900px]:size-72">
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
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="What to record">
            {MODES.map((item) => {
              const selected = mode === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={starting}
                  onClick={() => setMode(item.id)}
                  className={cn(
                    "grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors",
                    selected
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background hover:bg-accent",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-10 items-center justify-center rounded-full",
                      selected ? "bg-background/15" : "bg-muted",
                    )}
                  >
                    <Icon className="size-[18px]" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-none">{item.title}</span>
                    <span
                      className={cn(
                        "mt-1.5 block text-xs leading-none",
                        selected ? "text-background/70" : "text-muted-foreground",
                      )}
                    >
                      {item.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-sm leading-6 text-muted-foreground">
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
    </div>
  );
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
