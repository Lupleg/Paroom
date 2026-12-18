import type { ReactNode } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useSettingsStore } from "@/store/settings-store";
import {
  COUNTDOWN_OPTIONS,
  FRAME_RATE_OPTIONS,
  QUALITY_OPTIONS,
  RESOLUTION_OPTIONS,
  THEME_OPTIONS,
  WEBCAM_OPTIONS,
} from "@/utils/settings";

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
        description="These choices are stored in the local database and apply the next time you record."
      />

      <div className="flex min-h-5 items-center gap-3 text-sm">
        {error ? <p className="text-destructive">{error}</p> : null}
        {!error && status ? <p className="text-muted-foreground">{status}</p> : null}
        {loading && !settings ? <p className="text-muted-foreground">Loading settings…</p> : null}
      </div>

      {settings ? (
        <div className="flex max-w-xl flex-col gap-8">
          <Section title="Recording">
            <SettingSelect
              id="resolution"
              label="Resolution"
              value={settings.resolution}
              options={RESOLUTION_OPTIONS}
              onChange={(value) => void save("resolution", value)}
            />
            <SettingSelect
              id="frame-rate"
              label="Frame rate"
              value={String(settings.frameRate)}
              options={FRAME_RATE_OPTIONS}
              onChange={(value) => void save("frame_rate", value)}
            />
            <SettingSelect
              id="quality"
              label="Video quality"
              value={settings.videoQuality}
              options={QUALITY_OPTIONS}
              onChange={(value) => void save("video_quality", value)}
            />
            <SettingSelect
              id="countdown"
              label="Countdown"
              value={String(settings.countdownSeconds)}
              options={COUNTDOWN_OPTIONS}
              onChange={(value) => void save("countdown_seconds", value)}
            />
          </Section>

          <Separator />

          <Section title="Webcam">
            <SettingSelect
              id="webcam-position"
              label="Bubble position"
              value={settings.webcamPosition}
              options={WEBCAM_OPTIONS}
              onChange={(value) => void save("webcam_position", value)}
            />
          </Section>

          <Separator />

          <Section title="Devices">
            <div>
              <div className="text-sm font-medium">Microphone</div>
              <p className="mt-1 text-sm text-muted-foreground">System default</p>
            </div>
            <div>
              <div className="text-sm font-medium">Camera</div>
              <p className="mt-1 text-sm text-muted-foreground">System default</p>
            </div>
            <p className="text-sm leading-6 text-muted-foreground">
              Device lists appear when microphone and camera detection is linked. The saved choice
              is system default until then.
            </p>
          </Section>

          <Separator />

          <Section title="Storage">
            <div className="flex flex-col gap-2">
              <Label>Recordings folder</Label>
              <p className="break-all text-sm" title={settings.saveLocation}>
                {settings.saveLocation}
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => void chooseFolder()}>
                  Change folder
                </Button>
                <Button type="button" variant="ghost" onClick={() => void revealFolder()}>
                  Show in folder
                </Button>
              </div>
            </div>
          </Section>

          <Separator />

          <Section title="Appearance">
            <SettingSelect
              id="theme"
              label="Theme"
              value={settings.theme}
              options={THEME_OPTIONS}
              onChange={(value) => void save("theme", value)}
            />
          </Section>
        </div>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-sm font-medium">{title}</h2>
      {children}
    </section>
  );
}

function SettingSelect({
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
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
