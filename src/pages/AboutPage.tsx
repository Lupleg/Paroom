import type { ReactNode } from "react";
import { Camera, Clapperboard, FolderOpen, HardDrive, Mic, Monitor, Shield } from "lucide-react";

import { Mark } from "@/components/layout/Mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSettingsStore } from "@/store/settings-store";
import { cn } from "@/utils/cn";

export function AboutPage() {
  const info = useSettingsStore((state) => state.info);
  const error = useSettingsStore((state) => state.error);
  const loading = useSettingsStore((state) => state.loading);
  const revealFolder = useSettingsStore((state) => state.revealFolder);
  const version = info?.version ?? (loading ? "…" : "—");
  const captureReady = info?.captureReady ?? false;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section className="rounded-[1.6rem] border border-border bg-card p-6 shadow-soft sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Mark className="size-16 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              About
            </p>
            <h1 className="mt-2 text-[2rem] leading-none font-medium tracking-tight">Paroom</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
              A local screen recorder for this computer. Capture the display, a selected area, or
              your camera, with your face in a circle you can drag while recording.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Badge>Version {version}</Badge>
          <Badge variant="outline">Offline</Badge>
          <Badge variant="outline">No account</Badge>
          {info ? (
            <Badge variant={captureReady ? "secondary" : "outline"}>
              {captureReady ? "Capture ready" : "Capture unavailable"}
            </Badge>
          ) : null}
        </div>
      </section>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading && !info ? <p className="text-sm text-muted-foreground">Loading application info…</p> : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <Principle
          icon={<Shield className="size-4" />}
          title="Stays here"
          detail="Recordings, settings, and playback stay on this machine. Nothing is uploaded."
        />
        <Principle
          icon={<Monitor className="size-4" />}
          title="Three ways to record"
          detail="Full screen, a region you drag, or the camera alone."
        />
        <Principle
          icon={<HardDrive className="size-4" />}
          title="Your folder"
          detail="Each take is saved as a video file you can open, keep, or delete."
        />
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium">Capture on this computer</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              {info?.captureDetail ??
                "Screen recording uses the system capture service for this computer."}
            </p>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium",
              captureReady ? "bg-muted text-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            <span
              className={cn("size-2 rounded-full", captureReady ? "bg-record" : "bg-muted-foreground/50")}
              aria-hidden="true"
            />
            {info ? (captureReady ? "Ready" : "Not ready") : "Unknown"}
          </span>
        </div>

        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          <Spec icon={<Monitor className="size-4" />} label="Screen" value={info?.captureBackend} />
          <Spec icon={<Mic className="size-4" />} label="Audio" value={info?.audioBackend} />
          <Spec icon={<Camera className="size-4" />} label="Camera" value={info?.cameraBackend} />
          <Spec icon={<Clapperboard className="size-4" />} label="Encoder" value={info?.encoderBackend} />
        </dl>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
            <FolderOpen className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-medium">Recordings folder</h2>
            <p className="mt-2 break-all text-sm leading-6 text-muted-foreground" title={info?.saveLocation}>
              {info?.saveLocation ?? "The folder appears when Paroom is open in the desktop window."}
            </p>
            <div className="mt-4">
              <Button variant="outline" onClick={() => void revealFolder()} disabled={!info}>
                Show recordings folder
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-medium">This installation</h2>
        </div>
        <dl className="divide-y divide-border">
          <Fact
            label="System"
            value={info ? `${platformLabel(info.platform)} · ${archLabel(info.arch, info.platform)}` : undefined}
          />
          <Fact label="Identifier" value={info?.identifier} />
          <Fact label="Library database" value={info?.databasePath} />
        </dl>
      </section>
    </div>
  );
}

function Principle({
  icon,
  title,
  detail,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-4 shadow-soft">
      <span className="flex size-9 items-center justify-center rounded-full bg-muted text-foreground">
        {icon}
      </span>
      <h2 className="mt-3 text-sm font-medium">{title}</h2>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{detail}</p>
    </div>
  );
}

function Spec({ icon, label, value }: { icon: ReactNode; label: string; value?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/70 px-3 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-card text-foreground">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="truncate text-sm font-medium" title={value}>
          {value ?? "—"}
        </dd>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value?: string }) {
  return (
    <div className="grid gap-1 px-5 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-start">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-all text-sm">{value ?? "—"}</dd>
    </div>
  );
}

function platformLabel(platform: string) {
  if (platform === "macos") {
    return "macOS";
  }
  if (platform === "windows") {
    return "Windows";
  }
  return platform;
}

function archLabel(arch: string, platform: string) {
  if (arch === "aarch64") {
    return platform === "macos" ? "Apple silicon" : "ARM64";
  }
  if (arch === "x86_64") {
    return "64-bit";
  }
  return arch;
}
