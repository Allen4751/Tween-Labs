import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  bindServiceWorkerRegistration,
  checkForAppUpdates,
  markUpdateActivated,
} from './utils/appUpdates.ts';

if (typeof window !== 'undefined' && !(window as Window & { tweenDesktop?: { isElectron?: boolean } }).tweenDesktop?.isElectron) {
  const hadController = Boolean(navigator.serviceWorker?.controller);

  const checkSilent = () => {
    if (navigator.onLine !== false) {
      void checkForAppUpdates();
    }
  };

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, r) {
      bindServiceWorkerRegistration(r, hadController);
      if (r) {
        setInterval(checkSilent, 5 * 60 * 1000);
      }
    },
  });

  window.addEventListener('focus', checkSilent);
  window.addEventListener('online', checkSilent);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkSilent();
  });

  if (hadController) {
    navigator.serviceWorker?.addEventListener('controllerchange', () => {
      markUpdateActivated();
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
