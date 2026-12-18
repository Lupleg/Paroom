import { PhysicalPosition, getCurrentWindow } from "@tauri-apps/api/window";
import { useRef, type PointerEvent as ReactPointerEvent } from "react";

import { inDesktopShell } from "@/services/paroom";

type DragState = {
  pointerId: number;
  screenX: number;
  screenY: number;
  winX: number;
  winY: number;
  factor: number;
};

export function useWindowDrag() {
  const drag = useRef<DragState | null>(null);

  async function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (!inDesktopShell() || event.button !== 0) {
      return;
    }
    if ((event.target as HTMLElement).closest("[data-no-drag]")) {
      return;
    }
    const current = getCurrentWindow();
    const [factor, position] = await Promise.all([current.scaleFactor(), current.outerPosition()]);
    drag.current = {
      pointerId: event.pointerId,
      screenX: event.screenX,
      screenY: event.screenY,
      winX: position.x,
      winY: position.y,
      factor,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  async function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const state = drag.current;
    if (!state || event.pointerId !== state.pointerId) {
      return;
    }
    const dx = (event.screenX - state.screenX) * state.factor;
    const dy = (event.screenY - state.screenY) * state.factor;
    await getCurrentWindow().setPosition(
      new PhysicalPosition(Math.round(state.winX + dx), Math.round(state.winY + dy)),
    );
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
    }
  }

  return { onPointerDown, onPointerMove, onPointerUp };
}
