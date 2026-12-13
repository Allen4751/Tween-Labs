# Tween Studio Mobile App (Android & iOS)

Build native Android (`.apk` / `.aab`) and iOS (`.ipa`) mobile apps using Capacitor, sharing the exact same animation engine, canvas renderer, and touch-friendly studio UI.

## Quick Setup

1. Install mobile dependencies inside `mobile/`:
   ```bash
   cd mobile
   npm install
   ```
2. Add native platform projects (first time only):
   ```bash
   npx cap add android
   # On macOS for iOS:
   npx cap add ios
   ```
3. Sync web build into the native app and open Android Studio / Xcode:
   ```bash
   npm run sync
   npm run open:android
   # or on macOS:
   npm run open:ios
   ```

## Automatic Updates from Git (Even After Compiling)

There are two seamless ways compiled mobile (and desktop) apps receive updates pushed to Git:

### Option A — Live Git Deployment Sync (No Reinstall Required)
1. Deploy your repo's web build (e.g., Vercel, Netlify, GitHub Pages, or Cloud Run) so every `git push` updates your live URL.
2. Put that URL in `mobile/live-sync.json` (and `desktop/live-sync.json`), or set `TWEEN_LIVE_URL=https://your-live-url` before running `npm run sync` — **or** paste your Live Sync URL directly inside the app via **App & Updates → Live Git Sync**.
3. When online, the app detects every new Git commit via `/version.json` and updates automatically; when offline, it continues running locally.

### Option B — Automated GitHub Actions Releases
The included `.github/workflows/build-apps.yml` automatically builds updated Android APK, Web `dist/`, and Desktop packages whenever you push to `main`.
