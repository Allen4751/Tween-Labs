# Tween Studio Desktop App (Windows, macOS & Linux)

This folder packages **Tween Studio** into a native desktop application using **Electron** and bundled **FFmpeg** (`ffmpeg-static`) for native disk saves, system menus, hardware-accelerated playback, and universal H.264 MP4 export.

## Prerequisites

- **Node.js 20+** installed on your computer
- Web dependencies installed in the repository root (`npm install`)

## 1. Install Desktop Packaging Dependencies

Run inside the `desktop/` folder:

```bash
cd desktop
npm install
```

## 2. Run Desktop App in Development

In terminal 1 (repository root):
```bash
npm run dev
```

In terminal 2 (`desktop/`):
```bash
npm run dev
```

## 3. Build Native Installers

Run inside `desktop/`:

- **Windows (`.exe` NSIS Installer + Portable `.exe`)**:
  ```bash
  npm run build:win
  ```
- **macOS (`.dmg` + `.zip`)**:
  ```bash
  npm run build:mac
  ```
- **Linux (`.AppImage` + `.deb`)**:
  ```bash
  npm run build:linux
  ```

Built installers and executables will appear in the `release/` directory at the project root.

## Desktop Features Included

- **Direct File System Save (`Ctrl+S` / `Ctrl+Shift+S` / `Ctrl+O`)**: Open and overwrite `.tween.json` project files directly on disk without duplicate Downloads copies.
- **Native Menu Bar & Unsaved Close Guard**: System File, Edit, Playback, View, and Help menus plus unsaved-changes confirmation when closing.
- **Native MP4 Export via Bundled FFmpeg**: Encodes exported animations to standard H.264 + AAC `.mp4` files with `-movflags +faststart`.
