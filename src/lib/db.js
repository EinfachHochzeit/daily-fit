import { openDB } from 'idb';

const DB_NAME = 'dailyfit';
const VERSION = 1;

export const STORES = [
  'kv', 'checkins', 'photos', 'foods', 'foodlog', 'exercises', 'workouts',
  'sessions', 'routines', 'stretchlogs', 'runs', 'goals'
];

/* Ist IndexedDB gesperrt (z. B. privates Surfen oder eingebettete Vorschau),
   läuft die App mit einem Speicher im Arbeitsspeicher weiter. */
export let memoryMode = false;
let KeyRange = typeof IDBKeyRange !== 'undefined' ? IDBKeyRange : null;
let ready = null;
function ensureFactory() {
  if (ready) return ready;
  ready = (async () => {
    try {
      const idb = window.indexedDB;
      if (!idb) throw new Error('kein IndexedDB');
      await new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('Zeitüberschreitung')), 3000);
        const r = idb.open('__dailyfit_probe');
        r.onsuccess = () => {
          clearTimeout(t);
          r.result.close();
          res();
        };
        r.onerror = () => {
          clearTimeout(t);
          rej(r.error);
        };
      });
    } catch (e) {
      const fake = await import('fake-indexeddb');
      const names = ['indexedDB', 'IDBKeyRange', 'IDBCursor', 'IDBCursorWithValue', 'IDBDatabase', 'IDBFactory', 'IDBIndex', 'IDBObjectStore', 'IDBOpenDBRequest', 'IDBRequest', 'IDBTransaction', 'IDBVersionChangeEvent'];
      for (const [k, v] of names.filter((n) => fake[n]).map((n) => [n, fake[n]])) {
        try {
          Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
        } catch (x) {}
      }
      KeyRange = fake.IDBKeyRange;
      memoryMode = true;
      console.warn('Daily Fit: IndexedDB nicht verfügbar – Daten werden nur im Arbeitsspeicher gehalten.', e);
    }
  })();
  return ready;
}

let dbp;
export function db() {
  if (!dbp) {
    dbp = ensureFactory().then(() => openDB(DB_NAME, VERSION, {
      upgrade(d) {
        d.createObjectStore('kv');
        d.createObjectStore('checkins', { keyPath: 'date' });
        d.createObjectStore('photos', { keyPath: 'date' });
        const f = d.createObjectStore('foods', { keyPath: 'id' });
        f.createIndex('barcode', 'barcode');
        const fl = d.createObjectStore('foodlog', { keyPath: 'id' });
        fl.createIndex('date', 'date');
        d.createObjectStore('exercises', { keyPath: 'id' });
        d.createObjectStore('workouts', { keyPath: 'id' });
        const s = d.createObjectStore('sessions', { keyPath: 'id' });
        s.createIndex('date', 'date');
        d.createObjectStore('routines', { keyPath: 'id' });
        const sl = d.createObjectStore('stretchlogs', { keyPath: 'id' });
        sl.createIndex('date', 'date');
        const r = d.createObjectStore('runs', { keyPath: 'id' });
        r.createIndex('date', 'date');
        d.createObjectStore('goals', { keyPath: 'id' });
      }
    }));
  }
  return dbp;
}

export function notify(store) {
  window.dispatchEvent(new CustomEvent('db-change', { detail: store }));
}

export const get = async (s, k) => (await db()).get(s, k);
export const all = async (s) => (await db()).getAll(s);
export const byDate = async (s, date) => (await db()).getAllFromIndex(s, 'date', date);
export const inRange = async (s, from, to) =>
  (await db()).getAllFromIndex(s, 'date', KeyRange.bound(from, to));
export const byIndex = async (s, idx, v) => (await db()).getAllFromIndex(s, idx, v);

export async function put(s, v, k) {
  if (k === undefined) await (await db()).put(s, v);
  else await (await db()).put(s, v, k);
  notify(s);
  return v;
}

export async function del(s, k) {
  await (await db()).delete(s, k);
  notify(s);
}

export async function getKV(k, def) {
  const v = await get('kv', k);
  return v === undefined ? def : v;
}
export const setKV = (k, v) => put('kv', v, k);

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export async function clearAll() {
  const d = await db();
  const tx = d.transaction(STORES, 'readwrite');
  await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
  await tx.done;
  notify('*');
}
