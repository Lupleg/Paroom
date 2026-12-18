import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";

import { App } from "@/app/App";
import { CameraBubble } from "@/pages/CameraBubble";
import { inDesktopShell } from "@/services/paroom";
import "@/styles/globals.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Paroom could not find the application root.");
}

const bubble = isCameraBubble();
if (bubble) {
  document.documentElement.classList.add("camera-bubble");
}

createRoot(root).render(bubble ? <CameraBubble /> : <StrictMode><App /></StrictMode>);

function isCameraBubble(): boolean {
  if (new URLSearchParams(window.location.search).get("view") === "bubble") {
    return true;
  }
  if (!inDesktopShell()) {
    return false;
  }
  try {
    return getCurrentWindow().label === "camera-bubble";
  } catch {
    return false;
  }
}
