import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { X } from "lucide-react";

import { Sidebar } from "@/components/layout/Sidebar";
import { useAppData } from "@/hooks/use-app-data";
import { useTheme } from "@/hooks/use-theme";
import { AboutPage } from "@/pages/AboutPage";
import { HomePage } from "@/pages/HomePage";
import { LegalPage } from "@/pages/LegalPage";
import { RecordPage } from "@/pages/RecordPage";
import { RecordingsPage } from "@/pages/RecordingsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { StudiosPage } from "@/pages/StudiosPage";
import { inDesktopShell } from "@/services/paroom";
import { useLibraryStore } from "@/store/library-store";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";
import { cn } from "@/utils/cn";

export function App() {
  const page = useUiStore((state) => state.page);
  const studioEditorOpen = useUiStore((state) => state.studioEditorOpen);
  const banner = useUiStore((state) => state.banner);
  const setPage = useUiStore((state) => state.setPage);
  const setBanner = useUiStore((state) => state.setBanner);
  const clearBanner = useUiStore((state) => state.clearBanner);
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
    <div
      className={cn(
        "flex h-full min-h-0 bg-background text-foreground",
        studioEditorOpen && "dark",
      )}
    >
      {studioEditorOpen ? null : <Sidebar />}
      <main className={cn("min-w-0 flex-1", page === "studios" ? "overflow-hidden" : "overflow-y-auto")}>
        <div
          className={cn(
            "mx-auto flex w-full flex-col",
            page === "studios"
              ? studioEditorOpen
                ? "h-full min-h-0 max-w-none p-0"
                : "h-full min-h-0 max-w-none px-6 py-6"
              : "max-w-5xl px-8 py-8 lg:px-10",
          )}
        >
          {banner ? (
            <div
              className={cn(
                "flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm",
                page === "studios" ? "mb-3" : "mb-6",
                banner.error
                  ? "border-destructive/20 bg-destructive/8 text-destructive"
                  : "border-border bg-card text-foreground shadow-soft",
              )}
            >
              <p>{banner.text}</p>
              <button
                type="button"
                aria-label="Dismiss message"
                className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => clearBanner()}
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}
          {page === "home" ? <HomePage /> : null}
          {page === "recordings" ? <RecordingsPage /> : null}
          {page === "studios" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <StudiosPage />
            </div>
          ) : null}
          {page === "record" ? <RecordPage /> : null}
          {page === "settings" ? <SettingsPage /> : null}
          {page === "about" ? <AboutPage /> : null}
          {page === "legal" ? <LegalPage /> : null}
        </div>
      </main>
    </div>
  );
}
