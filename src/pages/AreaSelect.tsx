import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { cancelArea, inDesktopShell, submitArea } from "@/services/paroom";

type Draft = { x: number; y: number; width: number; height: number };

const MIN_SIZE = 80;

export function AreaSelect() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const ready = draft !== null && draft.width >= MIN_SIZE && draft.height >= MIN_SIZE;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        void cancel();
      }
      if (event.key === "Enter" && ready && draft) {
        void confirm(draft);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft, ready]);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("[data-no-drag]")) {
      return;
    }
    origin.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft({ x: event.clientX, y: event.clientY, width: 0, height: 0 });
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!origin.current) {
      return;
    }
    const x = Math.min(origin.current.x, event.clientX);
    const y = Math.min(origin.current.y, event.clientY);
    setDraft({
      x,
      y,
      width: Math.abs(event.clientX - origin.current.x),
      height: Math.abs(event.clientY - origin.current.y),
    });
  }

  function onPointerUp() {
    origin.current = null;
  }

  async function confirm(selection: Draft) {
    if (!inDesktopShell()) {
      return;
    }
    const current = getCurrentWindow();
    const [factor, position] = await Promise.all([current.scaleFactor(), current.outerPosition()]);
    await submitArea({
      x: position.x / factor + selection.x,
      y: position.y / factor + selection.y,
      width: selection.width,
      height: selection.height,
    });
  }

  async function cancel() {
    if (!inDesktopShell()) {
      return;
    }
    await cancelArea();
  }

  return (
    <div
      className="relative h-full w-full cursor-crosshair text-white"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      {draft && draft.width > 1 && draft.height > 1 ? (
        <div
          className="pointer-events-none absolute rounded-lg border-2 border-white"
          style={{
            left: draft.x,
            top: draft.y,
            width: draft.width,
            height: draft.height,
            boxShadow: "0 0 0 9999px rgba(18, 14, 12, 0.52)",
          }}
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-black/45" />
      )}

      <div
        data-no-drag
        className="pointer-events-none absolute inset-x-0 top-8 flex justify-center"
      >
        <div className="rounded-full bg-[#1c1614]/88 px-4 py-2 text-sm shadow-lg ring-1 ring-white/70">
          Drag to choose the area that will be recorded
        </div>
      </div>

      <div data-no-drag className="absolute inset-x-0 bottom-8 flex justify-center">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-[#1c1614]/92 px-3 py-2 shadow-2xl ring-1 ring-white/75">
          <span className="px-2 text-sm tabular-nums text-white/80">
            {draft ? `${Math.round(draft.width)} × ${Math.round(draft.height)}` : "No area yet"}
          </span>
          <Button type="button" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={() => void cancel()}>
            Cancel
          </Button>
          <Button type="button" disabled={!ready} onClick={() => draft && void confirm(draft)}>
            Record this area
          </Button>
        </div>
      </div>
    </div>
  );
}
