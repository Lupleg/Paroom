=# PAROOM — COMPLETE CROSS-PLATFORM DESKTOP APPLICATION DEVELOPMENT PROMPT

## 1. Your role

Act as a senior Rust engineer, Tauri desktop application architect, React/TypeScript developer, multimedia systems engineer, and DevOps engineer.

Your responsibility is to build **Paroom**, a professional offline-first desktop screen recording and video messaging application inspired by Loom.

Paroom must be a fully functional desktop application for:

- Windows 10 and Windows 11.
- macOS Apple Silicon (ARM64).
- macOS Intel (x86_64), where practical.

The application must work without internet access. All recording, processing, editing, playback, settings, and file management must happen locally.

This is a real software product, not a UI demonstration or prototype.

---

# 2. MANDATORY TECHNOLOGY STACK

Use the following technologies throughout the project. Do not randomly substitute technologies without explaining why a change is necessary.

| Area | Technology | Purpose |
|---|---|---|
| Desktop framework | Tauri 2 | Native desktop application |
| Backend | Rust | Core application logic and recording engine |
| Frontend | React 19+ | Application interface |
| Programming language | TypeScript | Frontend development |
| Build tool | Vite | Frontend development and bundling |
| Styling | Tailwind CSS | UI styling |
| UI components | shadcn/ui | Reusable interface components |
| Icons | Lucide React | Application icons |
| Database | SQLite | Local metadata and settings |
| Database access | SQLx | Rust database access and migrations |
| Video processing | FFmpeg | Video editing, trimming and encoding |
| Video format | MP4 | Final video container |
| Video codec | H.264 | Video encoding |
| Audio codec | AAC | Audio encoding |
| State management | Zustand | Frontend application state |
| Form validation | Zod | Frontend input validation |
| Testing | Vitest | Frontend testing |
| Backend testing | Rust tests | Backend logic testing |
| End-to-end testing | Playwright where compatible | UI and workflow testing |
| CI/CD | GitHub Actions | Automated cross-platform builds |
| Version control | Git | Source management |

### Native operating-system technologies

Use native APIs for reliable multimedia capture.

**Windows:**
- Windows Graphics Capture API for screen capture.
- WASAPI for microphone and audio capture.
- Windows camera capture APIs where appropriate.
- Media Foundation for native media integration where beneficial.
- Windows hardware encoding where supported.

**macOS:**
- ScreenCaptureKit for screen recording.
- Core Audio for audio capture.
- AVFoundation for camera capture.
- VideoToolbox for hardware-accelerated encoding where supported.

Use Rust bindings and platform-specific implementations where appropriate.

Do not assume that Windows and macOS capture APIs are interchangeable.

### Important technology requirements

- Use Rust as the main recording and processing backend.
- Keep the recording engine independent of React and Tauri commands.
- Use SQLite for metadata, not for storing video files.
- Bundle the required FFmpeg runtime with the application.
- Use hardware acceleration when available, with software encoding as a fallback.
- Ensure all runtime dependencies work offline.
- Avoid unnecessary dependencies.

---

# 3. PRODUCT OBJECTIVE

Paroom should provide a Loom-like recording experience without requiring cloud services.

Users should be able to:

1. Record their entire screen.
2. Record a specific application window.
3. Record a custom screen region where supported.
4. Record screen and webcam simultaneously.
5. Capture microphone audio.
6. Pause and resume recordings.
7. Display a movable webcam bubble.
8. Edit recordings.
9. Trim videos.
10. Play videos locally.
11. Organize recordings.
12. Export videos as MP4.
13. Share videos through locally installed applications.

There must be:

- No mandatory accounts.
- No authentication servers.
- No cloud storage.
- No mandatory internet connection.
- No online activation.
- No automatic uploading.
- No mandatory subscriptions.

---

# 4. APPLICATION ARCHITECTURE

Use a modular architecture.

Separate the application into three major layers:

### Frontend layer
React + TypeScript + Tailwind CSS.

Responsible for:
- Dashboard.
- Recording interface.
- Recording controls.
- Device selection.
- Video library.
- Video player.
- Video editor.
- Settings.

### Backend layer
Rust + Tauri 2.

Responsible for:
- Application commands.
- Recording coordination.
- Device management.
- File management.
- Database access.
- Permissions.
- Platform integration.

### Multimedia engine
Rust + native operating-system APIs + FFmpeg.

Responsible for:
- Screen capture.
- Camera capture.
- Audio capture.
- Audio/video synchronization.
- Video encoding.
- Webcam compositing.
- MP4 generation.
- Video editing.

The multimedia engine must not depend on React components.

Use well-defined interfaces between these layers.

---

# 5. REQUIRED FEATURES

## A. Dashboard

Build a modern dashboard with:

- Paroom branding.
- Start Recording button.
- Recent recordings.
- Total recordings.
- Storage usage.
- Search.
- Navigation sidebar.
- Settings access.

Navigation:

- Home
- Recordings
- Settings
- About

## B. Screen recording

Implement actual screen recording.

Support:

- Full screen.
- Specific application window.
- Custom region where supported.
- Screen-only recording.
- Screen and webcam.
- Microphone capture.
- Pause and resume.
- Stop recording.
- Recording countdown.
- Recording timer.
- Device selection.
- Resolution selection.
- Frame-rate selection.

## C. Webcam integration

Implement:

- Webcam preview.
- Floating webcam bubble.
- Movable webcam bubble.
- Resizable webcam bubble.
- Camera enable/disable.
- Webcam positioning.
- Webcam compositing into the final video.

Ensure the screen and webcam streams are synchronized.

## D. Floating recording toolbar

Create a separate always-on-top recording control window.

Include:

- Timer.
- Pause.
- Resume.
- Stop.
- Microphone toggle.
- Camera toggle.

Use Tauri's multi-window capabilities.

Avoid recording the toolbar itself where the platform's capture API supports exclusion.

## E. Recording library

Use SQLite for recording metadata.

Users should be able to:

- Browse recordings.
- Search recordings.
- Rename recordings.
- Delete recordings.
- Sort recordings.
- View thumbnails.
- View recording duration.
- View file size.
- Open videos.
- Open containing folders.

Store actual video files in the local filesystem.

## F. Video player

Build an integrated player with:

- Play/pause.
- Timeline.
- Seeking.
- Volume.
- Fullscreen.
- Playback speed.
- Duration display.

## G. Video editor

Use FFmpeg for:

- Trimming the beginning.
- Trimming the ending.
- Creating edited copies.
- Exporting MP4.
- Preserving the original recording.

Do not implement an unnecessarily complicated professional video editor.

## H. Settings

Include:

- Recording resolution.
- Frame rate.
- Video quality.
- Default save location.
- Microphone selection.
- Camera selection.
- Webcam bubble position.
- Countdown duration.
- Dark/light theme.
- Storage usage.
- Application information.

Persist settings locally using SQLite.

---

# 6. PROJECT STRUCTURE

Use a clean and maintainable structure similar to:

```text
paroom/
├── src/
│   ├── app/
│   ├── components/
│   │   ├── ui/
│   │   ├── dashboard/
│   │   ├── recorder/
│   │   ├── toolbar/
│   │   ├── library/
│   │   ├── player/
│   │   └── editor/
│   ├── pages/
│   ├── hooks/
│   ├── services/
│   ├── store/
│   ├── types/
│   ├── utils/
│   └── styles/
│
├── src-tauri/
│   ├── src/
│   │   ├── commands/
│   │   ├── engine/
│   │   ├── platform/
│   │   │   ├── windows/
│   │   │   └── macos/
│   │   ├── storage/
│   │   ├── errors/
│   │   ├── lib.rs
│   │   └── main.rs
│   ├── migrations/
│   ├── icons/
│   ├── Cargo.toml
│   └── tauri.conf.json
│
├── .github/
│   └── workflows/
│       └── release.yml
│
├── package.json
├── vite.config.ts
├── tsconfig.json
├── README.md
├── BUILD.md
└── LICENSE
```

You can improve this structure if required, but maintain modular separation.

---

# 7. DATABASE DESIGN

Use SQLite with SQLx.

Create migrations for:

### recordings

- id
- title
- file_path
- thumbnail_path
- duration
- file_size
- resolution
- frame_rate
- created_at
- updated_at

### settings

- id
- key
- value
- updated_at

### recording_metadata

- id
- recording_id
- microphone_name
- camera_name
- recording_mode
- video_codec
- audio_codec

Use proper indexes and foreign keys.

Implement database initialization and migration handling.

---

# 8. WINDOWS AND MACOS INSTALLERS

This is a mandatory deliverable.

Paroom must produce real installable desktop packages.

## Windows build

Use:

- Tauri 2 bundler.
- NSIS installer.
- Windows x64 target.
- Windows native capture dependencies.
- Bundled FFmpeg runtime.

Generate:

`Paroom-Setup-1.0.0.exe`

The installer must:

- Install Paroom.
- Create application shortcuts.
- Register the application properly.
- Support uninstallation.
- Include all required runtime dependencies.
- Work without internet access.

Support MSI packaging if practical.

## macOS build

Use:

- Tauri 2 bundler.
- DMG packaging.
- Apple Silicon ARM64.
- Intel x86_64 where practical.
- macOS native capture dependencies.
- Bundled FFmpeg runtime.

Generate:

`Paroom-1.0.0-macos-arm64.dmg`

And, where supported:

`Paroom-1.0.0-macos-x64.dmg`

The DMG must contain an installable `.app` bundle.

Prepare the application for:

- Apple Developer ID signing.
- Hardened runtime.
- Required entitlements.
- Notarization.
- Stapling.

Document the Apple Developer account requirements.

Do not hardcode certificates or credentials.

## Build environment rule

Build and test Windows packages on Windows and macOS packages on macOS.

Do not assume that cross-compilation of native capture dependencies will work.

---

# 9. GITHUB ACTIONS AUTOMATION

Use GitHub Actions to automate the builds.

Create separate build jobs.

### Windows job

- Use a Windows runner.
- Install Rust.
- Install Node.js.
- Install required dependencies.
- Build the frontend.
- Build the Rust backend.
- Generate the NSIS installer.
- Upload the `.exe` installer as an artifact.

### macOS job

- Use macOS runners.
- Install Rust.
- Install Node.js.
- Install required dependencies.
- Build the frontend.
- Build the Rust backend.
- Generate the `.dmg`.
- Upload the `.dmg` as an artifact.

Support:

- Windows x64.
- macOS ARM64.
- macOS x86_64 where practical.

Use separate jobs and platform-specific configurations.

Add a release workflow that creates downloadable installers when a version tag is pushed, for example:

`v1.0.0`

Release assets should include:

- Paroom-Setup-1.0.0.exe
- Paroom-1.0.0-macos-arm64.dmg
- Paroom-1.0.0-macos-x64.dmg

Only publish successful builds.

---

# 10. FFmpeg CONFIGURATION

FFmpeg must be included in the final application distribution.

Use a controlled and reproducible FFmpeg build or distribution.

Requirements:

- H.264 encoding.
- AAC audio encoding.
- MP4 muxing.
- Video trimming.
- Thumbnail generation.
- Hardware encoding where supported.
- Software encoding fallback.

Investigate LGPL/GPL implications before choosing a distribution configuration.

Do not assume the user's computer has FFmpeg installed.

Verify that the packaged application can locate and run FFmpeg offline.

---

# 11. SECURITY AND PRIVACY

Use Tauri 2 security features.

Requirements:

- Least-privilege permissions.
- Strict command validation.
- Safe filesystem access.
- Safe process execution.
- No shell command injection.
- No hidden telemetry.
- No automatic uploads.
- No remote API calls.
- No external tracking.

Use secure Rust process invocation for FFmpeg.

Never interpolate user-controlled values into shell commands.

---

# 12. IMPLEMENTATION PHASES

Implement in the following order.

**Phase 1: Project foundation**
- Initialize Tauri 2.
- Set up React and TypeScript.
- Configure Vite.
- Configure Tailwind CSS.
- Install shadcn/ui.
- Install Lucide React.
- Configure Zustand.
- Set up Rust.
- Set up SQLite and SQLx.
- Create the initial dashboard.

**Phase 2: Device management**
- Screen detection.
- Camera detection.
- Microphone detection.
- Device selection.
- Permissions.
- Webcam preview.
- Microphone testing.

**Phase 3: Recording engine**
- Windows screen capture.
- macOS screen capture.
- Audio capture.
- Video encoding.
- Recording synchronization.
- Pause/resume.
- Stop/finalize.

**Phase 4: Webcam**
- Camera capture.
- Floating webcam bubble.
- Webcam positioning.
- Compositing.

**Phase 5: Library**
- SQLite metadata.
- Thumbnails.
- Search.
- Rename.
- Delete.
- Sorting.
- File management.

**Phase 6: Player**
- Local video playback.
- Timeline.
- Seeking.
- Playback speed.
- Fullscreen.

**Phase 7: Editor**
- Video trimming.
- Preview.
- Export.
- FFmpeg integration.

**Phase 8: Packaging**
- Windows EXE.
- macOS DMG.
- Application icons.
- Runtime dependencies.
- Signing preparation.
- Build documentation.

**Phase 9: Automated builds**
- GitHub Actions.
- Windows workflow.
- macOS workflow.
- Artifact uploads.
- Release automation.

**Phase 10: Testing**
- Functional testing.
- Offline testing.
- Long recording tests.
- Memory testing.
- Installer testing.
- Platform-specific testing.

---

# 13. REQUIRED COMMANDS

Create working package scripts for:

```bash
npm run dev
npm run build
npm run tauri dev
npm run tauri build
npm run build:windows
npm run build:macos
npm run test
```

Ensure scripts use the actual configured Tauri CLI and build targets.

Do not create scripts that merely print messages or pretend to build installers.

Document all build prerequisites.

---

# 14. FINAL ACCEPTANCE CRITERIA

Paroom is not complete until the following are verified:

- [ ] Application launches on Windows.
- [ ] Application launches on macOS.
- [ ] Screen recording works on Windows.
- [ ] Screen recording works on macOS.
- [ ] Microphone capture works.
- [ ] Webcam capture works.
- [ ] Webcam bubble works.
- [ ] Pause and resume work.
- [ ] Recordings save as valid MP4 files.
- [ ] Video library works.
- [ ] Video playback works.
- [ ] Video trimming works.
- [ ] MP4 export works.
- [ ] Offline operation works.
- [ ] Windows EXE installer is generated and tested.
- [ ] macOS DMG installer is generated and tested.
- [ ] GitHub Actions builds both platforms.
- [ ] Documentation is complete.

Do not mark a feature as complete if it has only been mocked or implemented in the UI.

---

# 15. INSTRUCTIONS FOR CURSOR AGENT

Before coding:

1. Inspect the repository.
2. Identify existing project configuration.
3. Check the development operating system.
4. Verify Rust, Node.js and required build tools.
5. Identify native multimedia dependencies.
6. Create a clear implementation plan.

Then proceed phase by phase.

After each phase:

- Run the build.
- Run tests.
- Fix errors.
- Verify the actual implementation.
- Update documentation.
- Report completed and outstanding work.

Do not attempt to implement the entire application in one large code generation step.

Do not replace native recording functionality with browser-based screen capture merely to simplify development.

Do not compromise the offline-first requirement.

**FINAL PRIORITY: Build a stable professional desktop application that generates a real Windows EXE installer and a real macOS DMG installer. Both installed versions must be able to record, save, play and export videos without requiring an internet connection.**

Start with Phase 1 and continue systematically.