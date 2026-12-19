import type { ReactNode } from "react";
import {
  Camera,
  Clapperboard,
  Film,
  FolderOpen,
  Mic,
  Laptop,
  Monitor,
  Settings,
  Shield,
  WifiOff,
} from "lucide-react";

import { Mark } from "@/components/layout/Mark";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore, type Page } from "@/store/ui-store";
import { cn } from "@/utils/cn";

export function AboutPage() {
  const info = useSettingsStore((state) => state.info);
  const error = useSettingsStore((state) => state.error);
  const loading = useSettingsStore((state) => state.loading);
  const revealFolder = useSettingsStore((state) => state.revealFolder);
  const setPage = useUiStore((state) => state.setPage);
  const version = info?.version ?? (loading ? "…" : "—");
  const captureReady = info?.captureReady ?? false;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header>
        <div className="flex items-center gap-4">
          <Mark className="size-14 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-[2rem] leading-none font-medium tracking-tight">Paroom</h1>
            <p className="mt-2 text-sm text-muted-foreground">Version {version}</p>
          </div>
        </div>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">
          Paroom is a local screen recorder. Capture the display, a selected area, or your camera,
          and keep the recording on this computer.
        </p>
      </header>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <section className="grid gap-3 sm:grid-cols-2">
        <ActionTile
          icon={<span className="size-2.5 rounded-full bg-record" aria-hidden="true" />}
          title="Record"
          onClick={() => setPage("record")}
        />
        <ActionTile icon={<Film className="size-5" />} title="Recordings" onClick={() => setPage("recordings")} />
        <ActionTile icon={<Settings className="size-5" />} title="Settings" onClick={() => setPage("settings")} />
        <ActionTile
          icon={<FolderOpen className="size-5" />}
          title="Folder"
          disabled={!info}
          onClick={() => void revealFolder()}
        />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatusTile icon={<WifiOff className="size-5" />} title="Offline" />
        <StatusTile icon={<Shield className="size-5" />} title="No account" />
        <StatusTile
          icon={<Monitor className="size-5" />}
          title={info ? (captureReady ? "Ready" : "Not ready") : "Capture"}
          tone={info && captureReady ? "ready" : "muted"}
        />
        <StatusTile
          icon={<Laptop className="size-5" />}
          title={info ? platformLabel(info.platform) : "System"}
        />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatusTile icon={<Monitor className="size-5" />} title={info?.captureBackend ?? "Screen"} />
        <StatusTile icon={<Mic className="size-5" />} title={info?.audioBackend ?? "Audio"} />
        <StatusTile icon={<Camera className="size-5" />} title={info?.cameraBackend ?? "Camera"} />
        <StatusTile icon={<Clapperboard className="size-5" />} title={info?.encoderBackend ?? "Encoder"} />
      </section>
    </div>
  );
}

function ActionTile({
  icon,
  title,
  onClick,
  disabled = false,
}: {
  icon: ReactNode;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-28 items-center gap-4 rounded-[1.4rem] border border-border bg-card px-5 py-5 text-left shadow-soft transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
        {icon}
      </span>
      <span className="text-lg font-medium tracking-tight">{title}</span>
    </button>
  );
}

function StatusTile({
  icon,
  title,
  tone = "muted",
}: {
  icon: ReactNode;
  title: string;
  tone?: "ready" | "muted";
}) {
  return (
    <div className="flex min-h-28 flex-col items-center justify-center gap-3 rounded-[1.4rem] border border-border bg-card px-3 py-4 text-center shadow-soft">
      <span
        className={cn(
          "flex size-11 items-center justify-center rounded-2xl bg-muted",
          tone === "ready" ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <span className="text-sm font-medium tracking-tight">{title}</span>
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
