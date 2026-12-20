import type { ReactNode } from "react";
import { Folder, FolderOpen, Monitor, Moon, Sun } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useSettingsStore } from "@/store/settings-store";
import type { Theme, WebcamPosition } from "@/types/settings";
import { cn } from "@/utils/cn";
import {
  COUNTDOWN_OPTIONS,
  FRAME_RATE_OPTIONS,
  QUALITY_OPTIONS,
  RESOLUTION_OPTIONS,
  THEME_OPTIONS,
  WEBCAM_OPTIONS,
} from "@/utils/settings";

const THEME_ICONS: Record<Theme, typeof Sun> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

const WEBCAM_CORNERS: Record<WebcamPosition, string> = {
  "top-left": "top-1.5 left-1.5",
  "top-right": "top-1.5 right-1.5",
  "bottom-left": "bottom-1.5 left-1.5",
  "bottom-right": "bottom-1.5 right-1.5",
};

export function SettingsPage() {
  const settings = useSettingsStore((state) => state.settings);
  const loading = useSettingsStore((state) => state.loading);
  const error = useSettingsStore((state) => state.error);
  const status = useSettingsStore((state) => state.status);
  const save = useSettingsStore((state) => state.save);
  const chooseFolder = useSettingsStore((state) => state.chooseFolder);
  const revealFolder = useSettingsStore((state) => state.revealFolder);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Preferences"
        title="Settings"
        description="Saved on this computer. Changes apply the next time you record."
        actions={
          status && !error ? (
            <p className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
              {status}
            </p>
          ) : null
        }
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading && !settings ? <p className="text-sm text-muted-foreground">Loading settings…</p> : null}

      {settings ? (
        <div className="flex max-w-3xl flex-col gap-7">
          <SettingsGroup title="Recording">
            <SettingRow label="Resolution" htmlFor="resolution">
              <SegmentedControl
                id="resolution"
                label="Resolution"
                value={settings.resolution}
                options={RESOLUTION_OPTIONS}
                onChange={(value) => void save("resolution", value)}
              />
            </SettingRow>
            <SettingRow label="Frame rate" htmlFor="frame-rate">
              <SegmentedControl
                id="frame-rate"
                label="Frame rate"
                value={String(settings.frameRate)}
                options={FRAME_RATE_OPTIONS}
                onChange={(value) => void save("frame_rate", value)}
              />
            </SettingRow>
            <SettingRow label="Video quality" htmlFor="quality">
              <SegmentedControl
                id="quality"
                label="Video quality"
                value={settings.videoQuality}
                options={QUALITY_OPTIONS}
                onChange={(value) => void save("video_quality", value)}
              />
            </SettingRow>
            <SettingRow label="Countdown" htmlFor="countdown">
              <SegmentedControl
                id="countdown"
                label="Countdown"
                value={String(settings.countdownSeconds)}
                options={COUNTDOWN_OPTIONS}
                onChange={(value) => void save("countdown_seconds", value)}
              />
            </SettingRow>
          </SettingsGroup>

          <SettingsGroup title="Camera">
            <div className="px-5 py-4">
              <p className="text-sm font-medium" id="webcam-position-label">
                Bubble position
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Where your face sits on the recording.
              </p>
              <WebcamPositionPicker
                value={settings.webcamPosition}
                onChange={(value) => void save("webcam_position", value)}
              />
            </div>
          </SettingsGroup>

          <SettingsGroup title="Devices">
            <SettingRow label="Microphone">
              <span className="text-sm text-muted-foreground">System default</span>
            </SettingRow>
            <SettingRow label="Camera">
              <span className="text-sm text-muted-foreground">System default</span>
            </SettingRow>
            <p className="px-5 py-3 text-xs leading-5 text-muted-foreground">
              Device lists appear when microphone and camera detection is linked.
            </p>
          </SettingsGroup>

          <SettingsGroup title="Storage">
            <div className="flex flex-col gap-3 px-5 py-4">
              <p className="text-sm font-medium">Recordings folder</p>
              <div className="flex min-w-0 items-center gap-3 rounded-xl bg-muted px-3 py-2.5">
                <Folder className="size-4 shrink-0 text-muted-foreground" />
                <p className="min-w-0 truncate text-sm" title={settings.saveLocation}>
                  {settings.saveLocation}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void chooseFolder()}>
                  Change folder
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => void revealFolder()}>
                  <FolderOpen />
                  Show in folder
                </Button>
              </div>
            </div>
          </SettingsGroup>

          <SettingsGroup title="Appearance">
            <div className="px-5 py-4">
              <p className="text-sm font-medium" id="theme-label">
                Theme
              </p>
              <div
                className="mt-3 grid grid-cols-3 gap-2"
                role="radiogroup"
                aria-labelledby="theme-label"
              >
                {THEME_OPTIONS.map((option) => {
                  const selected = settings.theme === option.value;
                  const Icon = THEME_ICONS[option.value];
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => void save("theme", option.value)}
                      className={cn(
                        "flex flex-col items-center gap-2 rounded-xl border px-3 py-3 text-center transition-colors",
                        selected
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background hover:bg-accent",
                      )}
                    >
                      <Icon className="size-4" strokeWidth={1.75} />
                      <span className="text-xs font-medium">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </SettingsGroup>
        </div>
      ) : null}
    </div>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
        {title}
      </h2>
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
        {children}
      </div>
    </section>
  );
}

function SettingRow({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
        </label>
      ) : (
        <div className="text-sm font-medium">{label}</div>
      )}
      <div className="sm:shrink-0">{children}</div>
    </div>
  );
}

function SegmentedControl({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={label}
      className="inline-flex max-w-full flex-nowrap rounded-full bg-muted p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-8 rounded-full px-3 text-xs font-medium transition-colors",
              selected
                ? "bg-card text-foreground shadow-soft"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function WebcamPositionPicker({
  value,
  onChange,
}: {
  value: WebcamPosition;
  onChange: (value: WebcamPosition) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby="webcam-position-label"
      className="mt-3 grid grid-cols-2 gap-2"
    >
      {WEBCAM_OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-colors",
              selected
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background hover:bg-accent",
            )}
          >
            <span
              className={cn(
                "relative block h-14 w-full rounded-lg",
                selected ? "bg-background/15" : "bg-muted",
              )}
            >
              <span
                className={cn(
                  "absolute size-5 rounded-full",
                  WEBCAM_CORNERS[option.value],
                  selected ? "bg-background" : "bg-foreground/70",
                )}
              />
            </span>
            <span className="px-0.5 text-xs font-medium">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
