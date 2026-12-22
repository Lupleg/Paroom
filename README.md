# Paroom

Paroom is an offline desktop application for screen recording and video messaging. Recordings, settings, and the library stay on the computer. The app does not require an account, a server, or a network connection.

This repository is in active development. Phase 1 is the desktop foundation: a Tauri 2 shell, a local SQLite catalog, and the Home, Recordings, Settings, and About screens.

## What works now

- The desktop window, sidebar, and local theme preference.
- A SQLite database for settings and recording metadata. Video files are not stored in the database.
- Settings for resolution, frame rate, quality, countdown, webcam position, theme, and the recordings folder.
- Dashboard totals and a searchable recordings list. Both read the local catalog, which is empty until capture exists.
- A capture status page that names the operating-system backend and reports that native capture is not linked yet.

## What is not in this build

- Screen, window, region, camera, and microphone capture.
- Pause and resume, the floating toolbar, and a bundled FFmpeg runtime.
- Studios can edit a multi-track timeline, mix audio, add titles and captions, correct color, and export MP4 when FFmpeg and ffprobe are available on this computer.
- Signed installers. GitHub Actions builds an unsigned Windows NSIS installer and unsigned macOS DMGs on native runners. Signing and notarization come later.

Do not treat the Start recording button as a working recorder. It opens the capture status page. The button on that page stays disabled until the native engine is linked.

## Develop

Prerequisites are listed in [BUILD.md](BUILD.md).

```bash
npm install
npm run tauri dev
```

The interface is also available at `http://localhost:1420` during development. Outside the desktop window, the library and settings cannot be opened.

## Test

```bash
npm test
cargo test --manifest-path src-tauri/Cargo.toml
npm run build
```

## Version

The application version is `0.1.0` until recording, playback, export, and both installers are verified.
