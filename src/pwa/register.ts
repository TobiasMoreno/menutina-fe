import { useEffect, useState, useSyncExternalStore } from 'react';

type Listener = () => void;
let waiting: ServiceWorker | null = null;
/** Sólo una actualización confirmada recarga: la primera instalación también cambia el controlador. */
let confirmed = false;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((l) => l());

/** Guarda el worker en espera para ofrecer la actualización. */
function track(registration: ServiceWorkerRegistration) {
  const offer = (worker: ServiceWorker | null) => {
    // Sin controlador es la primera instalación: no hay versión anterior que reemplazar.
    if (worker && navigator.serviceWorker.controller) {
      waiting = worker;
      notify();
    }
  };
  offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'installed') offer(installing);
    });
  });
}

/** Registra el service worker sólo en builds de producción. */
export function registerServiceWorker(
  container: ServiceWorkerContainer | undefined = navigator.serviceWorker,
) {
  if (!container || !import.meta.env.PROD) return;
  container.addEventListener('controllerchange', () => {
    if (!confirmed) return;
    confirmed = false;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    container
      .register('/sw.js', { scope: '/' })
      .then(track)
      .catch(() => {
        // Sin service worker la app sigue funcionando en línea.
      });
  });
}

/** Hay una versión nueva instalada que espera confirmación. */
export function useUpdateAvailable() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting !== null,
  );
}
/** Activa la versión en espera; la página se recarga al tomar el control. */
export function applyUpdate() {
  if (!waiting) return;
  confirmed = true;
  waiting.postMessage('SKIP_WAITING');
}
/** Sólo para pruebas: simula un worker en espera. */
export function offerUpdateForTest(worker: ServiceWorker | null) {
  waiting = worker;
  notify();
}

/** Estado de conexión del navegador, actualizado con sus eventos. */
export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
