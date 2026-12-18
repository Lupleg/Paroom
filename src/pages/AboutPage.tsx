import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useSettingsStore } from "@/store/settings-store";

export function AboutPage() {
  const info = useSettingsStore((state) => state.info);
  const error = useSettingsStore((state) => state.error);
  const loading = useSettingsStore((state) => state.loading);
  const revealFolder = useSettingsStore((state) => state.revealFolder);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader
        kicker="Paroom"
        title="About"
        description="A local screen recorder. Recordings, settings, and playback stay on this computer."
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading && !info ? <p className="text-sm text-muted-foreground">Loading application info…</p> : null}

      <div className="flex flex-wrap gap-2">
        <Badge variant="outline">Offline</Badge>
        <Badge variant="outline">No account</Badge>
        <Badge variant="outline">{info?.captureReady ? "Capture ready" : "Capture not linked"}</Badge>
      </div>

      <dl className="grid gap-4 text-sm">
        <Fact label="Version" value={info ? `${info.name} ${info.version}` : undefined} />
        <Fact label="Identifier" value={info?.identifier} />
        <Fact
          label="System"
          value={info ? `${info.platform} · ${info.arch}` : undefined}
        />
        <Fact label="Screen capture" value={info?.captureBackend} />
        <Fact label="Audio" value={info?.audioBackend} />
        <Fact label="Camera" value={info?.cameraBackend} />
        <Fact label="Encoder" value={info?.encoderBackend} />
        <Fact label="Database" value={info?.databasePath} />
        <Fact label="Recordings" value={info?.saveLocation} />
      </dl>

      <Separator />

      <div className="flex flex-col gap-3 text-sm leading-6 text-muted-foreground">
        <p>
          Paroom does not sign you in, phone home, or upload a recording. Closing the network
          connection does not change how the library works.
        </p>
        <p>{info?.captureDetail}</p>
      </div>

      <div>
        <Button variant="outline" onClick={() => void revealFolder()} disabled={!info}>
          Show recordings folder
        </Button>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value?: string }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-all">{value ?? "—"}</dd>
    </div>
  );
}
