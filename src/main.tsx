import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  bindServiceWorkerRegistration,
  checkForAppUpdates,
  markUpdateActivated,
} from './utils/appUpdates.ts';

if (typeof window !== 'undefined') {
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has('_u')) {
      u.searchParams.delete('_u');
      window.history.replaceState(null, '', u.pathname + u.search + u.hash);
    }
  } catch {
    // ignore
  }
  const isElectron = Boolean((window as Window & { tweenDesktop?: { isElectron?: boolean } }).tweenDesktop?.isElectron);
  const isCapacitor = Boolean(window.Capacitor?.isNativePlatform?.());
  const checkSilent = () => {
    if (navigator.onLine !== false) {
      void checkForAppUpdates();
    }
  };

  if (!isElectron && !isCapacitor && 'serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker?.controller);
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, r) {
        bindServiceWorkerRegistration(r, hadController);
        if (r) {
          setInterval(checkSilent, 5 * 60 * 1000);
        }
      },
    });
    if (hadController) {
      navigator.serviceWorker?.addEventListener('controllerchange', () => {
        markUpdateActivated();
      });
    }
  } else {
    setTimeout(checkSilent, 2500);
    setInterval(checkSilent, 5 * 60 * 1000);
  }

  window.addEventListener('focus', checkSilent);
  window.addEventListener('online', checkSilent);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkSilent();
  });
}

createRoot(document.getElementById('root')!).render(<App />);
