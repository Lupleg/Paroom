import { create } from "zustand";

export type Page = "home" | "recordings" | "studios" | "record" | "settings" | "about" | "legal";

interface UiState {
  page: Page;
  banner: { text: string; error: boolean } | null;
  setPage: (page: Page) => void;
  setBanner: (banner: { text: string; error: boolean } | null) => void;
  clearBanner: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  page: "home",
  banner: null,
  setPage: (page) => set({ page }),
  setBanner: (banner) => set({ banner }),
  clearBanner: () => set({ banner: null }),
}));
