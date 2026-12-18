import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";

import { App } from "@/app/App";
import { AreaSelect } from "@/pages/AreaSelect";
import { CameraBubble } from "@/pages/CameraBubble";
import { inDesktopShell } from "@/services/paroom";
import "@/styles/globals.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Paroom could not find the application root.");
}

const view = shellView();
if (view !== "app") {
  document.documentElement.classList.add("overlay-clear");
}

createRoot(root).render(
  view === "bubble" ? (
    <CameraBubble />
  ) : view === "area" ? (
    <AreaSelect />
  ) : (
    <StrictMode>
      <App />
    </StrictMode>
  ),
);

function shellView(): "app" | "bubble" | "area" {
  const query = new URLSearchParams(window.location.search).get("view");
  if (query === "bubble" || query === "area") {
    return query;
  }
  if (!inDesktopShell()) {
    return "app";
  }
  try {
    const label = getCurrentWindow().label;
    if (label === "camera-bubble") {
      return "bubble";
    }
    if (label === "area-select") {
      return "area";
    }
  } catch {
    return "app";
  }
  return "app";
}
