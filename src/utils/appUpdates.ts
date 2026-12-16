export type AppUpdateStatus = 'idle' | 'checking' | 'installing' | 'ready' | 'up-to-date' | 'offline';

export interface BuildManifestInfo {
  version: string;
  buildTime: string;
  gitCommit: string;
  defaultLiveUrl?: string;
}

const LIVE_URL_STORAGE_KEY = 'tw-live-sync-url';
const DISMISSED_UPDATE_KEY = 'tw-dismissed-update';

let currentStatus: AppUpdateStatus = 'idle';
let swRegistration: ServiceWorkerRegistration | undefined;
let remoteBuildAvailable: BuildManifestInfo | null = null;
let sessionSwUpdateFound = false;
let currentUpdateSignature = '';
const listeners = new Set<() => void>();

function readDismissedSignature(): string {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(DISMISSED_UPDATE_KEY) || '' : '';
  } catch {
    return '';
  }
}

function writeDismissedSignature(sig: string): void {
  try {
    if (typeof sessionStorage !== 'undefined' && sig) {
      sessionStorage.setItem(DISMISSED_UPDATE_KEY, sig);
    }
  } catch {
    // ignore
  }
}

function isRemoteLiveSyncContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.tweenDesktop?.isElectron) return true;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  const proto = window.location.protocol;
  if (proto === 'file:' || proto === 'capacitor:' || proto === 'app:') return true;
  try {
    const customUrl = localStorage.getItem(LIVE_URL_STORAGE_KEY)?.trim() || '';
    return /^https?:\/\//i.test(customUrl);
  } catch {
    return false;
  }
}

export function getAppBuildInfo(): BuildManifestInfo {
  if (typeof __APP_BUILD_INFO__ !== 'undefined') {
    return __APP_BUILD_INFO__;
  }
  return {
    version: '2.0.0',
    buildTime: '',
    gitCommit: 'local',
    defaultLiveUrl: '',
  };
}

export function getStoredLiveSyncUrl(): string {
  try {
    const saved = localStorage.getItem(LIVE_URL_STORAGE_KEY)?.trim() || '';
    if (/^https?:\/\//i.test(saved)) return saved.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const def = getAppBuildInfo().defaultLiveUrl?.trim() || '';
  return /^https?:\/\//i.test(def) ? def.replace(/\/+$/, '') : '';
}

export async function saveLiveSyncUrl(url: string): Promise<{ ok: boolean; url: string; error?: string }> {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (cleaned && !/^https?:\/\//i.test(cleaned)) {
    return { ok: false, url: cleaned, error: 'URL must start with https:// or http://' };
  }
  try {
    if (cleaned) localStorage.setItem(LIVE_URL_STORAGE_KEY, cleaned);
    else localStorage.removeItem(LIVE_URL_STORAGE_KEY);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.tweenDesktop?.setLiveSyncUrl) {
    const res = await window.tweenDesktop.setLiveSyncUrl(cleaned);
    if (!res.ok) return { ok: false, url: cleaned, error: res.error };
  }
  return { ok: true, url: cleaned };
}

export function getRemoteUpdateInfo(): BuildManifestInfo | null {
  return remoteBuildAvailable;
}

function setStatus(next: AppUpdateStatus): void {
  if (currentStatus === next) return;
  currentStatus = next;
  listeners.forEach((fn) => fn());
}

export function getAppUpdateStatus(): AppUpdateStatus {
  return currentStatus;
}

export function subscribeAppUpdateStatus(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function dismissAppUpdateBanner(): void {
  writeDismissedSignature(currentUpdateSignature || 'sw-session');
  setStatus('idle');
}

function showReadyIfNotDismissed(sig: string): void {
  currentUpdateSignature = sig;
  if (readDismissedSignature() === sig) return;
  setStatus('ready');
}

export function bindServiceWorkerRegistration(reg: ServiceWorkerRegistration | undefined, hadController: boolean): void {
  swRegistration = reg;
  if (!reg) return;

  const watchWorker = (worker: ServiceWorker | null, fromUpdateFound: boolean) => {
    if (!worker) return;
    if (hadController && fromUpdateFound && worker.state === 'installing') {
      sessionSwUpdateFound = true;
      setStatus('installing');
    }
    worker.addEventListener('statechange', () => {
      if (!hadController) return;
      if (fromUpdateFound && worker.state === 'installing') {
        sessionSwUpdateFound = true;
        setStatus('installing');
      } else if (worker.state === 'installed' && navigator.serviceWorker?.controller && (fromUpdateFound || sessionSwUpdateFound)) {
        showReadyIfNotDismissed(worker.scriptURL || 'sw-waiting');
      }
    });
  };

  if (reg.installing && hadController) {
    sessionSwUpdateFound = true;
    watchWorker(reg.installing, true);
  } else if (reg.waiting && hadController) {
    showReadyIfNotDismissed(reg.waiting.scriptURL || 'sw-waiting');
  }

  reg.addEventListener('updatefound', () => {
    if (hadController) {
      sessionSwUpdateFound = true;
    }
    watchWorker(reg.installing, hadController);
  });
}

export function markUpdateActivated(): void {
  if (!sessionSwUpdateFound) return;
  showReadyIfNotDismissed('sw-activated-' + (getAppBuildInfo().gitCommit || '1'));
}

function isRemoteManifestNewer(remote: BuildManifestInfo, local: BuildManifestInfo): boolean {
  if (!remote || !remote.buildTime) return false;
  if (remote.gitCommit && local.gitCommit && remote.gitCommit !== 'local' && local.gitCommit !== 'local') {
    if (remote.gitCommit !== local.gitCommit) return true;
  }
  if (local.buildTime) {
    const rTime = Date.parse(remote.buildTime);
    const lTime = Date.parse(local.buildTime);
    if (Number.isFinite(rTime) && Number.isFinite(lTime) && rTime > lTime + 2000) {
      return true;
    }
  }
  return Boolean(remote.version && local.version && remote.version !== local.version);
}

async function checkRemoteGitManifest(): Promise<boolean> {
  if (typeof fetch === 'undefined' || !isRemoteLiveSyncContext()) return false;
  let baseUrl = getStoredLiveSyncUrl();
  if (!baseUrl && typeof window !== 'undefined' && window.tweenDesktop?.getLiveSyncUrl) {
    try {
      const desktopUrl = await window.tweenDesktop.getLiveSyncUrl();
      if (desktopUrl && /^https?:\/\//i.test(desktopUrl)) {
        baseUrl = desktopUrl.replace(/\/+$/, '');
      }
    } catch {
      // ignore
    }
  }
  if (!baseUrl) return false;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`${baseUrl}/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const remote = (await res.json()) as BuildManifestInfo;
    const local = getAppBuildInfo();
    if (isRemoteManifestNewer(remote, local)) {
      remoteBuildAvailable = remote;
      currentUpdateSignature = `remote:${remote.gitCommit || remote.buildTime}`;
      return true;
    }
    remoteBuildAvailable = null;
  } catch {
    // ignore offline/CORS check errors gracefully
  }
  return false;
}

export async function checkForAppUpdates(): Promise<AppUpdateStatus> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setStatus('offline');
    return 'offline';
  }
  setStatus('checking');
  try {
    if (swRegistration) {
      await swRegistration.update();
      if (swRegistration.installing && sessionSwUpdateFound) {
        setStatus('installing');
        return 'installing';
      }
      if (swRegistration.waiting) {
        const sig = swRegistration.waiting.scriptURL || 'sw-waiting';
        if (readDismissedSignature() !== sig) {
          currentUpdateSignature = sig;
          setStatus('ready');
          return 'ready';
        }
      }
    }
    const hasGitUpdate = await checkRemoteGitManifest();
    if (hasGitUpdate) {
      if (readDismissedSignature() !== currentUpdateSignature) {
        setStatus('ready');
        return 'ready';
      }
    }
    setStatus('up-to-date');
    return 'up-to-date';
  } catch {
    setStatus('up-to-date');
    return 'up-to-date';
  }
}

export function applyLiveAppUpdate(): void {
  if (typeof window === 'undefined') return;
  writeDismissedSignature(currentUpdateSignature || 'reloaded');
  if (window.tweenDesktop?.reloadApp) {
    void window.tweenDesktop.reloadApp();
    return;
  }
  const liveUrl = getStoredLiveSyncUrl();
  const isCapacitor = Boolean(window.Capacitor?.isNativePlatform?.());
  const proto = window.location.protocol;
  const isLocalBundledShell = isCapacitor || proto === 'file:' || proto === 'capacitor:' || proto === 'app:';
  if (liveUrl && isLocalBundledShell) {
    const nextUrl = new URL(liveUrl);
    nextUrl.searchParams.set('_u', remoteBuildAvailable?.gitCommit || String(Date.now()));
    window.location.replace(nextUrl.toString());
    return;
  }
  window.location.reload();
}
