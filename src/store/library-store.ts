import { create } from "zustand";

import {
  DESKTOP_REQUIRED,
  errorMessage,
  getDashboard,
  inDesktopShell,
  listRecordings,
} from "@/services/paroom";
import type { DashboardStats, Recording, RecordingSort, SortDirection } from "@/types/recording";

interface LibraryState {
  dashboard: DashboardStats | null;
  recordings: Recording[];
  loadingDashboard: boolean;
  loadingRecordings: boolean;
  dashboardError: string | null;
  recordingsError: string | null;
  search: string;
  sort: RecordingSort;
  direction: SortDirection;
  setSearch: (search: string) => void;
  setSort: (sort: RecordingSort) => void;
  setDirection: (direction: SortDirection) => void;
  loadDashboard: () => Promise<void>;
  loadRecordings: () => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  dashboard: null,
  recordings: [],
  loadingDashboard: false,
  loadingRecordings: false,
  dashboardError: null,
  recordingsError: null,
  search: "",
  sort: "createdAt",
  direction: "desc",
  setSearch: (search) => set({ search }),
  setSort: (sort) => set({ sort }),
  setDirection: (direction) => set({ direction }),
  loadDashboard: async () => {
    if (!inDesktopShell()) {
      set({
        dashboard: null,
        loadingDashboard: false,
        dashboardError: DESKTOP_REQUIRED,
      });
      return;
    }

    set({ loadingDashboard: true, dashboardError: null });
    try {
      const dashboard = await getDashboard();
      set({ dashboard, loadingDashboard: false });
    } catch (error) {
      set({ loadingDashboard: false, dashboardError: errorMessage(error) });
    }
  },
  loadRecordings: async () => {
    if (!inDesktopShell()) {
      set({
        recordings: [],
        loadingRecordings: false,
        recordingsError: DESKTOP_REQUIRED,
      });
      return;
    }

    const { search, sort, direction } = get();
    set({ loadingRecordings: true, recordingsError: null });
    try {
      const recordings = await listRecordings({ search, sort, direction });
      set({ recordings, loadingRecordings: false });
    } catch (error) {
      set({ loadingRecordings: false, recordingsError: errorMessage(error) });
    }
  },
}));
