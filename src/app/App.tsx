import { Sidebar } from "@/components/layout/Sidebar";
import { useAppData } from "@/hooks/use-app-data";
import { useTheme } from "@/hooks/use-theme";
import { AboutPage } from "@/pages/AboutPage";
import { HomePage } from "@/pages/HomePage";
import { RecordPage } from "@/pages/RecordPage";
import { RecordingsPage } from "@/pages/RecordingsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";

export function App() {
  const page = useUiStore((state) => state.page);
  const theme = useSettingsStore((state) => state.settings?.theme ?? "system");
  useTheme(theme);
  useAppData();

  return (
    <div className="flex h-full min-h-0 bg-background text-foreground">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col px-8 py-8">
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
