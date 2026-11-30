import type { Schemas } from '@/api/client';

export type OfflineSnapshot = Schemas['OfflineSnapshotDto'];

const DB = 'menutina-offline';
const STORE = 'snapshots';
/** Después de este plazo la descarga se muestra vencida: pedí una nueva. */
export const OFFLINE_MAX_AGE_DAYS = 7;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: 'userId' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = action(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(request ? request.result : undefined);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}
const available = () => typeof indexedDB !== 'undefined';

/**
 * Guarda la descarga de una persona. En el dispositivo vive una sola: la de
 * cualquier otra cuenta se borra en la misma transacción.
 */
export async function saveSnapshot(snapshot: OfflineSnapshot) {
  if (!available()) throw new Error('Este navegador no permite guardar datos.');
  await run('readwrite', (store) => {
    store.clear();
    store.put(snapshot);
  });
}
/** Sólo devuelve la descarga si pertenece a esa persona. */
export async function loadSnapshot(
  userId: string,
): Promise<OfflineSnapshot | null> {
  if (!available()) return null;
  try {
    const found = await run<OfflineSnapshot>('readonly', (store) =>
      store.get(userId),
    );
    return found && found.userId === userId ? found : null;
  } catch {
    return null;
  }
}
/**
 * Borra todo salvo la descarga de `keep`. Sin `keep` elimina la base completa:
 * cerrar sesión, eliminar la cuenta o cambiar de cuenta (AC-020).
 */
export async function purgeOffline(keep?: string) {
  if (!available()) return;
  try {
    if (keep) {
      const kept = await loadSnapshot(keep);
      await run('readwrite', (store) => {
        store.clear();
        if (kept) store.put(kept);
      });
      return;
    }
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase(DB);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  } catch {
    // Sin almacenamiento disponible no hay nada guardado.
  }
}
export function isExpired(snapshot: OfflineSnapshot, now = new Date()) {
  const age = now.getTime() - Date.parse(snapshot.downloadedAt);
  return age > OFFLINE_MAX_AGE_DAYS * 86_400_000;
}
