import { useEffect, useRef } from "react";

export function FacePreview({ stream }: { stream: MediaStream | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    video.srcObject = stream;
    if (stream) {
      void video.play().catch(() => undefined);
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      muted
      playsInline
      data-tauri-drag-region
      aria-label="Your camera"
      className="h-full w-full object-cover"
      style={{ transform: "scaleX(-1)" }}
    />
  );
}
