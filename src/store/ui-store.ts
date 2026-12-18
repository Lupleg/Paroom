import { create } from "zustand";

export type Page = "home" | "recordings" | "record" | "settings" | "about";

interface UiState {
  page: Page;
  setPage: (page: Page) => void;
}

export const useUiStore = create<UiState>((set) => ({
  page: "home",
  setPage: (page) => set({ page }),
}));
