import { create } from "zustand";

import {
  chooseSaveFolder,
  DESKTOP_REQUIRED,
  errorMessage,
  getAppInfo,
  getSettings,
  inDesktopShell,
  revealSaveLocation,
  updateSetting,
} from "@/services/paroom";
import type { AppInfo, AppSettings, SettingKey } from "@/types/settings";
import { parseSettingUpdate } from "@/utils/settings";

interface SettingsState {
  settings: AppSettings | null;
  info: AppInfo | null;
  loading: boolean;
  error: string | null;
  status: string | null;
  load: () => Promise<void>;
  save: (key: SettingKey, value: string) => Promise<void>;
  chooseFolder: () => Promise<void>;
  revealFolder: () => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: null,
  info: null,
  loading: false,
  error: null,
  status: null,
  load: async () => {
    if (!inDesktopShell()) {
      set({
        settings: null,
        info: null,
        loading: false,
        error: DESKTOP_REQUIRED,
      });
      return;
    }

    set({ loading: true, error: null });
    try {
      const [settings, info] = await Promise.all([getSettings(), getAppInfo()]);
      set({ settings, info, loading: false });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },
  save: async (key, value) => {
    const parsed = parseSettingUpdate(key, value);
    if (parsed === null) {
      set({ status: null, error: "That setting is not valid." });
      return;
    }

    set({ error: null, status: null });
    try {
      const settings = await updateSetting(key, parsed);
      set({ settings, status: "Saved" });
    } catch (error) {
      set({ error: errorMessage(error), status: null });
    }
  },
  chooseFolder: async () => {
    if (!inDesktopShell()) {
      set({ error: DESKTOP_REQUIRED });
      return;
    }

    try {
      const folder = await chooseSaveFolder();
      if (!folder) {
        return;
      }
      const parsed = parseSettingUpdate("save_location", folder);
      if (parsed === null) {
        set({ error: "Choose an absolute folder path.", status: null });
        return;
      }
      const settings = await updateSetting("save_location", parsed);
      set({ settings, error: null, status: "Saved" });
    } catch (error) {
      set({ error: errorMessage(error), status: null });
    }
  },
  revealFolder: async () => {
    if (!inDesktopShell()) {
      set({ error: DESKTOP_REQUIRED });
      return;
    }

    set({ error: null });
    try {
      await revealSaveLocation();
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },
}));
