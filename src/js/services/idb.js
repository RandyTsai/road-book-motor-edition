/**
 * Tiny IndexedDB wrapper for the "local" storage backends (photos, ride tracks).
 * One database "moto0102"; each store is keyed by `id`. Blobs can be stored directly.
 * Bump VERSION and add the store name to STORES when a new store is needed.
 */
const NAME = 'moto0102';
const VERSION = 2;
const STORES = ['photos', 'tracks'];

let dbP = null;
function open() {
  if (!dbP)
    dbP = new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VERSION);
      r.onupgradeneeded = () => {
        for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  return dbP;
}

/** Run one request in a transaction and resolve with its result once committed. */
async function run(store, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => res(req?.result);
    tx.onerror = () => rej(tx.error);
  });
}

export const idb = {
  all: (store) => run(store, 'readonly', (s) => s.getAll()).then((r) => r || []),
  get: (store, id) => run(store, 'readonly', (s) => s.get(id)),
  put: (store, rec) => run(store, 'readwrite', (s) => s.put(rec)),
  del: (store, id) => run(store, 'readwrite', (s) => s.delete(id)),
};
