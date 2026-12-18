import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";

import { Sidebar } from "@/components/layout/Sidebar";
import { useAppData } from "@/hooks/use-app-data";
import { useTheme } from "@/hooks/use-theme";
import { AboutPage } from "@/pages/AboutPage";
import { HomePage } from "@/pages/HomePage";
import { RecordPage } from "@/pages/RecordPage";
import { RecordingsPage } from "@/pages/RecordingsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { inDesktopShell } from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";

export function App() {
  const page = useUiStore((state) => state.page);
  const banner = useUiStore((state) => state.banner);
  const setPage = useUiStore((state) => state.setPage);
  const setBanner = useUiStore((state) => state.setBanner);
  const theme = useSettingsStore((state) => state.settings?.theme ?? "system");
  const loadDashboard = useLibraryStore((state) => state.loadDashboard);
  const loadRecordings = useLibraryStore((state) => state.loadRecordings);
  useTheme(theme);
  useAppData();

  useEffect(() => {
    if (!inDesktopShell()) {
      return;
    }
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void listen<{ ok: boolean; message: string }>("recording-finished", (event) => {
      setBanner({ text: event.payload.message, error: !event.payload.ok });
      if (event.payload.ok) {
        setPage("recordings");
        void loadDashboard();
        void loadRecordings();
      } else {
        setPage("record");
      }
    }).then((stop) => {
      if (cancelled) {
        stop();
        return;
      }
      unlisten = stop;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [loadDashboard, loadRecordings, setBanner, setPage]);

  return (
    <div className="flex h-full min-h-0 bg-background text-foreground">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col px-8 py-8">
          {banner ? (
            <p className={banner.error ? "mb-4 text-sm text-destructive" : "mb-4 text-sm text-muted-foreground"}>
              {banner.text}
            </p>
          ) : null}
          {page === "home" ? <HomePage /> : null}
          {page === "recordings" ? <RecordingsPage /> : null}
          {page === "record" ? <RecordPage /> : null}
          {page === "settings" ? <SettingsPage /> : null}
          {page === "about" ? <AboutPage /> : null}
        </div>
      </main>
    </div>
  );
}
