import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALLED_STORAGE_KEY = 'tw-pwa-installed';

function readStoredInstalled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredInstalled(val: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (val) localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    else localStorage.removeItem(INSTALLED_STORAGE_KEY);
  } catch {
    // ignore storage restriction
  }
}

function isDisplayModeInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & { tweenDesktop?: { isElectron?: boolean } };
  if (win.tweenDesktop?.isElectron) return true;
  if ((window.navigator as unknown as { standalone?: boolean }).standalone === true) return true;
  if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) return true;
  const modes = ['standalone', 'minimal-ui', 'fullscreen', 'window-controls-overlay'];
  return modes.some((m) => window.matchMedia?.(`(display-mode: ${m})`).matches);
}

// Capture beforeinstallprompt & appinstalled immediately at module load so events
// firing before React mounts are never missed.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let cachedInstalled = isDisplayModeInstalled() || readStoredInstalled();
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  if (isDisplayModeInstalled()) {
    writeStoredInstalled(true);
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    cachedDeferredPrompt = e as BeforeInstallPromptEvent;
    // Browsers only emit beforeinstallprompt when the app is NOT currently installed.
    // Clear persisted flag only if we are not inside a standalone/Electron window.
    if (!isDisplayModeInstalled()) {
      cachedInstalled = false;
      writeStoredInstalled(false);
    }
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    cachedInstalled = true;
    cachedDeferredPrompt = null;
    writeStoredInstalled(true);
    notifyListeners();
  });
}

function detectInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  if (isDisplayModeInstalled()) {
    writeStoredInstalled(true);
    return true;
  }
  return cachedInstalled || readStoredInstalled();
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => cachedDeferredPrompt,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectInstalled());
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    const sync = () => {
      setDeferredPrompt(cachedDeferredPrompt);
      setIsInstalled(detectInstalled());
    };
    listeners.add(sync);
    sync();

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);
    setIsAndroid(/android/.test(ua));

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    const nav = window.navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<{ platform?: string }[]>;
    };
    if (typeof nav.getInstalledRelatedApps === 'function') {
      nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            cachedInstalled = true;
            writeStoredInstalled(true);
            sync();
          }
        })
        .catch(() => {});
    }

    const queries = ['standalone', 'minimal-ui', 'fullscreen', 'window-controls-overlay'].map((m) =>
      window.matchMedia?.(`(display-mode: ${m})`),
    );
    const onDisplayChange = () => setIsInstalled(detectInstalled());
    queries.forEach((mq) => mq?.addEventListener?.('change', onDisplayChange));

    return () => {
      listeners.delete(sync);
      queries.forEach((mq) => mq?.removeEventListener?.('change', onDisplayChange));
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvt = deferredPrompt ?? cachedDeferredPrompt;
    if (!promptEvt) return false;
    await promptEvt.prompt();
    const { outcome } = await promptEvt.userChoice;
    if (outcome === 'accepted') {
      cachedInstalled = true;
      cachedDeferredPrompt = null;
      writeStoredInstalled(true);
      notifyListeners();
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
