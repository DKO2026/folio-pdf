// Folio — stockage de la session dans le navigateur (IndexedDB). Rien ne quitte l'appareil.
let dbp = null;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('folio', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('bloqué'));
  });
  return dbp;
}
const done = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export async function sessionGet(key) { return done((await db()).transaction('kv').objectStore('kv').get(key)); }
export async function sessionKeys() { return done((await db()).transaction('kv').objectStore('kv').getAllKeys()); }
/** Écrit et supprime en une seule transaction : la session enregistrée reste toujours cohérente. */
export async function sessionWrite(puts, dels = []) {
  const tx = (await db()).transaction('kv', 'readwrite'), st = tx.objectStore('kv');
  for (const [k, v] of puts) st.put(v, k);
  for (const k of dels) st.delete(k);
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });
}
export async function sessionClear() {
  const tx = (await db()).transaction('kv', 'readwrite'); tx.objectStore('kv').clear();
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });
}
