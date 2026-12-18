import { useEffect, useState } from "react";

import { cameraErrorMessage, openCamera } from "@/services/camera";

export function useCamera(enabled: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    let current: MediaStream | null = null;
    void openCamera()
      .then((next) => {
        if (cancelled) {
          stopStream(next);
          return;
        }
        current = next;
        setStream(next);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(cameraErrorMessage(reason));
        }
      });

    return () => {
      cancelled = true;
      if (current) {
        stopStream(current);
      }
    };
  }, [enabled]);

  return { stream, error };
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}
