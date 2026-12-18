import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";
import { formatResolution } from "@/utils/format";

export function RecordPage() {
  const setPage = useUiStore((state) => state.setPage);
  const info = useSettingsStore((state) => state.info);
  const settings = useSettingsStore((state) => state.settings);
  const error = useSettingsStore((state) => state.error);
  const loading = useSettingsStore((state) => state.loading);

  const ready = info?.captureReady ?? false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker="Capture"
        title="New recording"
        description="Screen, window, and camera capture run in the native engine. This build reports whether that engine is linked."
        actions={
          <Button variant="ghost" onClick={() => setPage("home")}>
            Back
          </Button>
        }
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading && !info ? <p className="text-sm text-muted-foreground">Checking the capture engine…</p> : null}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Recording engine</CardTitle>
            <Badge variant={ready ? "default" : "outline"}>
              {ready ? "Ready" : "Not linked"}
            </Badge>
          </div>
          <CardDescription>
            {info?.captureDetail ?? "Open Paroom in the desktop window to read the capture status."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 border-t border-border">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Fact label="Screen" value={info?.captureBackend} />
            <Fact label="Audio" value={info?.audioBackend} />
            <Fact label="Camera" value={info?.cameraBackend} />
            <Fact label="Encoder" value={info?.encoderBackend} />
          </dl>
          {settings ? (
            <p className="text-sm text-muted-foreground">
              Preferences: {formatResolution(settings.resolution)} · {settings.frameRate} fps ·{" "}
              {settings.countdownSeconds === 0
                ? "no countdown"
                : `${settings.countdownSeconds} second countdown`}
            </p>
          ) : null}
          <div>
            <Button disabled={!ready}>Start recording</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Fact({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1">{value ?? "—"}</dd>
    </div>
  );
}
