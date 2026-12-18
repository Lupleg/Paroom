import { useEffect, useRef, useState } from "react";

import { AvatarFrame } from "@/components/camera/AvatarFrame";
import { FacePreview } from "@/components/camera/FacePreview";
import { useCamera } from "@/hooks/use-camera";
import { useWindowDrag } from "@/hooks/use-window-drag";
import {
  appendRecording,
  errorMessage,
  inDesktopShell,
  recordingStatus,
  stopRecording,
} from "@/services/paroom";
import { formatDuration } from "@/utils/format";

export function CameraBubble() {
  const { stream, error } = useCamera(true);
  const drag = useWindowDrag();
  const [elapsed, setElapsed] = useState(0);
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState("screen");
  const recorder = useRef<MediaRecorder | null>(null);
  const drawing = useRef<number | null>(null);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Date.now() - started);
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!inDesktopShell()) {
      return;
    }
    let cancelled = false;
    void recordingStatus()
      .then((status) => {
        if (!cancelled && status.active) {
          setMode(status.mode);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (mode !== "camera" || !stream) {
      return;
    }
    const video = document.createElement("video");
    video.muted = true;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 720;
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const paint = () => {
      if (video.readyState >= 2) {
        drawMirroredCover(context, video, canvas.width);
      }
      drawing.current = window.requestAnimationFrame(paint);
    };
    drawing.current = window.requestAnimationFrame(paint);

    let mic: MediaStream | null = null;
    let closed = false;
    const output = canvas.captureStream(30);
    void navigator.mediaDevices
      ?.getUserMedia({ audio: true, video: false })
      .then((audio) => {
        if (closed) {
          audio.getTracks().forEach((track) => track.stop());
          return;
        }
        mic = audio;
        for (const track of audio.getAudioTracks()) {
          output.addTrack(track);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (closed) {
          return;
        }
        const mimeType = MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" : "";
        const next = mimeType ? new MediaRecorder(output, { mimeType }) : new MediaRecorder(output);
        recorder.current = next;
        next.start();
      });

    return () => {
      closed = true;
      if (drawing.current !== null) {
        window.cancelAnimationFrame(drawing.current);
      }
      mic?.getTracks().forEach((track) => track.stop());
      if (recorder.current && recorder.current.state !== "inactive") {
        recorder.current.stop();
      }
    };
  }, [mode, stream]);

  async function stop() {
    if (stopping) {
      return;
    }
    setStopping(true);
    setStopError(null);
    try {
      const active = recorder.current;
      if (mode === "camera" && active && active.state !== "inactive") {
        const blob = await finishRecorder(active);
        await writeBlob(blob);
      }
      await stopRecording();
    } catch (reason) {
      setStopping(false);
      setStopError(errorMessage(reason));
    }
  }

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center gap-3 bg-transparent ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      onPointerDown={(event) => {
        setDragging(true);
        void drag.onPointerDown(event);
      }}
      onPointerMove={(event) => void drag.onPointerMove(event)}
      onPointerUp={(event) => {
        setDragging(false);
        drag.onPointerUp(event);
      }}
      onPointerCancel={(event) => {
        setDragging(false);
        drag.onPointerUp(event);
      }}
    >
      <AvatarFrame live className="size-[292px] shrink-0">
        <div className="relative h-full w-full">
          {stream ? <FacePreview stream={stream} /> : null}
          {!stream ? (
            <div className="flex h-full items-center px-8 text-center text-sm leading-5 text-white">
              {error ?? "Opening the camera…"}
            </div>
          ) : null}
          <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
            <div className="flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white tabular-nums">
              <span className="size-1.5 rounded-full bg-record" />
              {formatDuration(elapsed)}
            </div>
          </div>
        </div>
      </AvatarFrame>
      <button
        type="button"
        data-no-drag
        onClick={() => void stop()}
        disabled={stopping || !inDesktopShell()}
        className="rounded-full bg-[#1c1614]/88 px-4 py-1.5 text-sm font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.28)] ring-1 ring-white/80 hover:bg-[#1c1614] disabled:opacity-60"
      >
        {stopping ? "Saving…" : "Stop"}
      </button>
      {stopError ? (
        <p data-no-drag className="max-w-64 text-center text-xs leading-4 text-white">
          {stopError}
        </p>
      ) : null}
    </div>
  );
}

function drawMirroredCover(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  size: number,
) {
  const sourceWidth = video.videoWidth || 1280;
  const sourceHeight = video.videoHeight || 720;
  const scale = Math.max(size / sourceWidth, size / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  const x = (size - width) / 2;
  const y = (size - height) / 2;
  context.save();
  context.translate(size, 0);
  context.scale(-1, 1);
  context.drawImage(video, x, y, width, height);
  context.restore();
}

function finishRecorder(recorder: MediaRecorder): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };
    recorder.onerror = () => reject(new Error("The camera recording stopped unexpectedly."));
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "video/mp4" }));
    recorder.stop();
  });
}

async function writeBlob(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const piece = 128 * 1024;
  for (let index = 0; index < bytes.length; index += piece) {
    await appendRecording(encodeBase64(bytes.subarray(index, index + piece)));
  }
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x2000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, index + step));
  }
  return btoa(binary);
}
