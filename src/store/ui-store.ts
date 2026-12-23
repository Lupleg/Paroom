import { create } from "zustand";

export type Page = "home" | "recordings" | "studios" | "record" | "settings" | "about" | "legal";

interface UiState {
  page: Page;
  banner: { text: string; error: boolean } | null;
  leaveGuard: (() => boolean) | null;
  studioRecordingId: string | null;
  studioEditorOpen: boolean;
  setPage: (page: Page) => void;
  setBanner: (banner: { text: string; error: boolean } | null) => void;
  setLeaveGuard: (guard: (() => boolean) | null) => void;
  setStudioRecordingId: (id: string | null) => void;
  setStudioEditorOpen: (open: boolean) => void;
  clearBanner: () => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  page: "home",
  banner: null,
  leaveGuard: null,
  studioRecordingId: null,
  studioEditorOpen: false,
  setPage: (page) => {
    const state = get();
    if (page !== state.page && state.leaveGuard && !state.leaveGuard()) {
      return;
    }
    set({ page, leaveGuard: page === state.page ? state.leaveGuard : null });
  },
  setBanner: (banner) => set({ banner }),
  setLeaveGuard: (leaveGuard) => set({ leaveGuard }),
  setStudioRecordingId: (studioRecordingId) => set({ studioRecordingId }),
  setStudioEditorOpen: (studioEditorOpen) => set({ studioEditorOpen }),
  clearBanner: () => set({ banner: null }),
}));
