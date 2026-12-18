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
            navigateFallbackDenylist: [/^\/api\//],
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
            enabled: false,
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
      {
        name: 'tween-studio-gemini-dev-api',
        configureServer(server) {
          server.middlewares.use('/api/gemini', async (req, res, next) => {
            const rawUrl = (req.url || '/').split('?')[0];
            const action = rawUrl.replace(/^\/+|\/+$/g, '') || (req.method === 'GET' ? 'status' : '');
            const guardMod = (await server.ssrLoadModule('/server/geminiGuard.ts')) as {
              validateGeminiRequest: (opts: Record<string, unknown>) => {
                ok: boolean;
                status?: number;
                error?: string;
                headers: Record<string, string>;
              };
              GEMINI_MAX_BODY_BYTES: number;
            };
            const contentLength = Number(req.headers['content-length'] || '');
            const guard = guardMod.validateGeminiRequest({
              method: req.method || 'GET',
              action,
              origin: typeof req.headers.origin === 'string' ? req.headers.origin : null,
              ip: req.socket.remoteAddress || 'unknown',
              contentLength: Number.isFinite(contentLength) ? contentLength : null,
              appClientHeader: typeof req.headers['x-tween-client'] === 'string' ? req.headers['x-tween-client'] : null,
            });
            for (const [name, value] of Object.entries(guard.headers)) res.setHeader(name, value);
            if (!guard.ok) {
              res.statusCode = guard.status || 403;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: guard.error || 'Forbidden' }));
              return;
            }
            if (req.method === 'OPTIONS') {
              res.statusCode = 204;
              res.end();
              return;
            }
            if (!action) {
              next();
              return;
            }
            try {
              let parsedBody: Record<string, unknown> = {};
              if (req.method === 'POST') {
                const chunks: Buffer[] = [];
                let totalBytes = 0;
                for await (const chunk of req) {
                  const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                  totalBytes += buf.length;
                  if (totalBytes > guardMod.GEMINI_MAX_BODY_BYTES) {
                    res.statusCode = 413;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ ok: false, error: 'Request payload too large.' }));
                    return;
                  }
                  chunks.push(buf);
                }
                const rawText = Buffer.concat(chunks).toString('utf8').trim();
                if (rawText) {
                  const obj = JSON.parse(rawText) as unknown;
                  if (obj && typeof obj === 'object') {
                    parsedBody = obj as Record<string, unknown>;
                  }
                }
              }
              const mod = (await server.ssrLoadModule('/server/geminiService.ts')) as {
                dispatchGeminiAction: (
                  a: string,
                  b: Record<string, unknown>,
                ) => Promise<{ status: number; body: Record<string, unknown> }>;
              };
              const result = await mod.dispatchGeminiAction(action, parsedBody);
              res.statusCode = result.status;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result.body));
            } catch (err) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: false,
                  error: err instanceof Error ? err.message : 'Gemini dev middleware error',
                }),
              );
            }
          });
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
