import * as fs from 'fs';
import * as path from 'path';

interface MobileCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  bundledWebRuntime?: boolean;
  server?: {
    url?: string;
    cleartext?: boolean;
    androidScheme?: string;
    iosScheme?: string;
    allowNavigation?: string[];
  };
  android?: {
    allowMixedContent?: boolean;
    backgroundColor?: string;
  };
  ios?: {
    contentInset?: 'automatic' | 'scrollableAxes' | 'never' | 'always';
    backgroundColor?: string;
    allowsLinkPreview?: boolean;
  };
  plugins?: {
    SplashScreen?: {
      launchAutoHide?: boolean;
      backgroundColor?: string;
      showSpinner?: boolean;
    };
    StatusBar?: {
      style?: 'DARK' | 'LIGHT' | 'DEFAULT';
      backgroundColor?: string;
      overlaysWebView?: boolean;
    };
  };
}

function readLiveSyncUrl(): string {
  const envUrl = (process.env.TWEEN_LIVE_URL || process.env.VITE_LIVE_APP_URL || '').trim();
  if (/^https?:\/\//i.test(envUrl)) return envUrl;
  const candidates = [
    path.resolve(__dirname, 'live-sync.json'),
    path.resolve(process.cwd(), 'live-sync.json'),
  ];
  for (const syncPath of candidates) {
    try {
      if (fs.existsSync(syncPath)) {
        const parsed = JSON.parse(fs.readFileSync(syncPath, 'utf8')) as { liveUrl?: string };
        if (parsed?.liveUrl && /^https?:\/\//i.test(parsed.liveUrl.trim())) {
          return parsed.liveUrl.trim();
        }
      }
    } catch (err) {
      console.warn('[capacitor.config] Failed reading live-sync.json at', syncPath, err);
    }
  }
  return '';
}

const liveUrl = readLiveSyncUrl();

const config: MobileCapacitorConfig = {
  appId: 'app.tweenstudio.mobile',
  appName: 'Tween Studio',
  webDir: '../dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    ...(liveUrl
      ? {
          url: liveUrl,
          cleartext: liveUrl.startsWith('http://'),
          allowNavigation: [new URL(liveUrl).hostname],
        }
      : {}),
  },
  android: {
    backgroundColor: '#141519',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#141519',
    allowsLinkPreview: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#141519',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#141519',
      overlaysWebView: false,
    },
  },
};

export default config;
