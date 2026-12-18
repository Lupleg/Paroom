import { useEffect } from "react";

import { useLibraryStore } from "@/store/library-store";
import { useSettingsStore } from "@/store/settings-store";

export function useAppData() {
  const loadSettings = useSettingsStore((state) => state.load);
  const loadDashboard = useLibraryStore((state) => state.loadDashboard);

  useEffect(() => {
    void loadSettings();
    void loadDashboard();
  }, [loadDashboard, loadSettings]);
}
