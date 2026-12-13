import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function resolveBuildInfo() {
  let version = '2.0.0';
  let gitCommit = 'local';
  let defaultLiveUrl = (process.env.VITE_LIVE_APP_URL || process.env.TWEEN_LIVE_URL || '').trim();
  try {
    const pkgPath = path.resolve(__dirname, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    if (pkg.version && pkg.version !== '0.0.0') version = pkg.version;
  } catch {
    // ignore
  }
  const envSha = (process.env.COMMIT_REF || process.env.GITHUB_SHA || '').trim();
  if (envSha) {
    gitCommit = envSha.slice(0, 7);
  } else {
    try {
      gitCommit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim() || 'local';
    } catch {
      gitCommit = 'local';
    }
  }
  if (!defaultLiveUrl) {
    for (const rel of ['mobile/live-sync.json', 'desktop/live-sync.json']) {
      try {
        const p = path.resolve(__dirname, rel);
        if (fs.existsSync(p)) {
          const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as { liveUrl?: string };
          if (parsed?.liveUrl && /^https?:\/\//i.test(parsed.liveUrl.trim())) {
            defaultLiveUrl = parsed.liveUrl.trim();
            break;
          }
        }
      } catch {
        // ignore
      }
    }
  }
  return {
    version,
    buildTime: new Date().toISOString(),
    gitCommit,
    defaultLiveUrl,
  };
}

export default defineConfig(() => {
  const isElectronBuild = process.env.ELECTRON_BUILD === 'true';
  const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true';
  const isNativeShellBuild = isElectronBuild || isCapacitorBuild;
  const buildInfo = resolveBuildInfo();
  return {
    base: isNativeShellBuild ? './' : '/',
    define: {
      __APP_BUILD_INFO__: JSON.stringify(buildInfo),
    },
    plugins: [
      react(),
      tailwindcss(),
        VitePWA({
          disable: isNativeShellBuild,
          registerType: 'autoUpdate',
          includeAssets: [
            'icon.svg',
            'apple-touch-icon.png',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png',
          ],
          manifest: {
            id: '/',
            name: 'Tween Studio',
            short_name: 'TweenStudio',
            description:
              '2D frame-by-frame and object tweening animation studio with layers, onion skinning, camera keyframes, character studio, lip sync, and multi-track audio.',
            theme_color: '#141519',
            background_color: '#141519',
            display: 'standalone',
            display_override: ['standalone', 'minimal-ui'],
            orientation: 'any',
            start_url: '/',
            scope: '/',
            icons: [
              {
                src: '/pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
              },
              {
                src: '/pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
              },
              {
                src: '/pwa-maskable-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
              },
            ],
          },
          workbox: {
            cleanupOutdatedCaches: true,
            skipWaiting: true,
            clientsClaim: true,
            globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
            maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
            runtimeCaching: [
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'google-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'gstatic-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
            ],
          },
          devOptions: {
            enabled: true,
            type: 'module',
          },
        }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.join(distDir, 'version.json'), JSON.stringify(buildInfo, null, 2));
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
