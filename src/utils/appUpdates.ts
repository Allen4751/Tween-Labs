export type AppUpdateStatus = 'idle' | 'checking' | 'installing' | 'ready' | 'up-to-date' | 'offline';

let currentStatus: AppUpdateStatus = 'idle';
let swRegistration: ServiceWorkerRegistration | undefined;
const listeners = new Set<() => void>();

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
  setStatus('idle');
}

export function bindServiceWorkerRegistration(reg: ServiceWorkerRegistration | undefined, hadController: boolean): void {
  swRegistration = reg;
  if (!reg) return;

  const watchWorker = (worker: ServiceWorker | null) => {
    if (!worker) return;
    if (hadController && worker.state === 'installing') {
      setStatus('installing');
    }
    worker.addEventListener('statechange', () => {
      if (!hadController) return;
      if (worker.state === 'installing') {
        setStatus('installing');
      } else if (worker.state === 'installed' && navigator.serviceWorker?.controller) {
        setStatus('ready');
      }
    });
  };

  if (reg.installing) {
    watchWorker(reg.installing);
  } else if (reg.waiting && hadController) {
    setStatus('ready');
  }

  reg.addEventListener('updatefound', () => {
    watchWorker(reg.installing);
  });
}

export function markUpdateActivated(): void {
  setStatus('ready');
}

export async function checkForAppUpdates(): Promise<AppUpdateStatus> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setStatus('offline');
    return 'offline';
  }
  if (!swRegistration) {
    setStatus('up-to-date');
    return 'up-to-date';
  }
  setStatus('checking');
  try {
    await swRegistration.update();
    if (swRegistration.installing) {
      setStatus('installing');
      return 'installing';
    }
    if (swRegistration.waiting) {
      setStatus('ready');
      return 'ready';
    }
    setStatus('up-to-date');
    return 'up-to-date';
  } catch {
    setStatus('up-to-date');
    return 'up-to-date';
  }
}
