# Building Paroom

Paroom is a Tauri 2 application. The React interface is built with Vite. The recording catalog and settings live in SQLite, opened by SQLx from Rust. Studios uses FFmpeg and ffprobe for timeline editing, audio mixing, titles, captions, color, and MP4 export. This build looks for those tools on the machine and does not yet bundle an FFmpeg runtime.

Build Windows installers on Windows and macOS installers on macOS. Native capture dependencies are not expected to cross-compile.

## Prerequisites

### Every platform

- Node.js 22 or newer, with npm
- Rust stable, installed with [rustup](https://rustup.rs)
- Git
- FFmpeg and ffprobe, for Studios editing. On macOS, `brew install ffmpeg`.

Check the tools:

```bash
node -v
npm -v
rustc --version
cargo --version
```

### macOS

- Xcode, or the Xcode command line tools
- Apple Silicon or Intel. `npm run build:macos` builds for the machine you are on.

ScreenCaptureKit, Core Audio, AVFoundation, and VideoToolbox are the intended capture and encode APIs. They are named by the app and are not linked in this phase.

### Windows

- Windows 10 or Windows 11, 64-bit
- Visual Studio Build Tools with the MSVC C++ workload
- The NSIS bundler support used by Tauri, which the Tauri CLI downloads or locates on the Windows machine
- WebView2, which current Windows 10 and Windows 11 installations already include

Windows Graphics Capture, WASAPI, and Media Foundation are the intended capture APIs. They are not linked in this phase.

## Install and run

From the repository root:

```bash
npm install
npm run tauri dev
```

Useful scripts:

| Script | What it runs |
| --- | --- |
| `npm run dev` | Vite only, on port 1420 |
| `npm run build` | Typecheck and bundle the interface |
| `npm run tauri dev` | Desktop app in development |
| `npm run tauri build` | Production app and the native bundle for this machine |
| `npm run build:macos` | Tauri DMG bundle. Run this on macOS. |
| `npm run build:windows` | Tauri NSIS installer for `x86_64-pc-windows-msvc`. Run this on Windows. |
| `npm test` | Frontend unit tests |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Database, settings, and engine tests |

`build:windows` is a real Tauri build command. On a Mac it fails because the MSVC target and Windows capture toolchain are not available, which is expected.

## Releases

During development, build each installer on a machine running that operating system. Do not cross-compile the native app.

GitHub Actions does the same split in [`.github/workflows/build.yml`](.github/workflows/build.yml):

| Runner | Installer |
| --- | --- |
| `windows-latest` | `Paroom-Setup-<version>.exe` |
| `macos-15` | `Paroom-<version>-macos-arm64.dmg` |
| `macos-15-intel` | `Paroom-<version>-macos-x64.dmg` |

Pull requests and pushes to `main` run the tests and upload those installers as workflow artifacts. They do not create a GitHub release.

A merge or push to `prods` publishes a GitHub release only when the Windows installer and both Mac DMGs all finish. The first release uses the version in `src-tauri/tauri.conf.json`. Each later `prods` merge raises the patch number, so `v0.1.0` is followed by `v0.1.1`, then `v0.1.2`. Users download `Paroom-Setup-<version>.exe` on Windows, `Paroom-<version>-macos-arm64.dmg` on Apple Silicon, or `Paroom-<version>-macos-x64.dmg` on an Intel Mac. A tag such as `v0.1.0` can also publish, and the tag must match the version in `src-tauri/tauri.conf.json`. The installers are unsigned.

## Where data is stored

- Database: the operating-system application support directory, file `paroom.db`. On macOS that is `~/Library/Application Support/com.paroom.desktop/paroom.db`.
- Recordings folder: the system video directory plus `Paroom`, unless you change it in Settings. The folder is created at startup. Video bytes will go here in a later phase. The database stores paths and metadata only.

## Offline use

The development commands need a network connection once, to download npm packages and Rust crates. After those are cached, `npm run tauri dev` and the built app do not call a remote API. There is no telemetry and no account check.

The desktop window may call the local Rust commands. Plugin access is limited to choosing a folder and revealing the recordings folder. The app is not permitted to open web URLs.

SQLite is compiled into the application through SQLx's bundled SQLite library. The app does not need a system SQLite install.

## Icons

`scripts/render-app-icon.mjs` writes `src-tauri/app-icon.png`. Generate the platform icon set with:

```bash
node scripts/render-app-icon.mjs
npm run tauri icon src-tauri/app-icon.png
```

## Signing

No certificates are stored in the repository. macOS Developer ID signing, hardened runtime, notarization, and stapling are prepared for in a later packaging phase. Windows signing is the same: the build must receive credentials from the environment, not from the source tree.

## Tests that must stay true

- Stored settings reject unknown keys and unsafe values.
- Recording search uses a bound parameter. A search string cannot change the SQL.
- Deleting a recording removes its metadata row.
- `capture_status().ready` stays false until a platform capture backend is actually linked.
