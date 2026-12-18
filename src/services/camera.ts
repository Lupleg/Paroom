export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("This window cannot open the camera.");
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: "user",
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  });
}

export async function primeMicrophone(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    for (const track of stream.getTracks()) {
      track.stop();
    }
  } catch {
    // The screen recording still starts. Sound is omitted when the microphone is blocked.
  }
}

export function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")) {
    return "Allow Paroom to use the camera in System Settings → Privacy & Security → Camera, then try again.";
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "The camera could not be opened.";
}
