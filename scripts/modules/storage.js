/* ============================================================
   Almacenamiento: IndexedDB y localStorage
   ============================================================ */

// Una sola conexión reutilizada
let dbP = null;
let idbDisabled = false;

/**
 * Obtiene la conexión a IndexedDB (promesa que resuelve con la base de datos)
 */
export function idb() {
  if (idbDisabled) return Promise.reject(new Error('IndexedDB deshabilitado'));
  if (!dbP) {
    dbP = new Promise((res, rej) => {
      try {
        const q = indexedDB.open('pueblos', 1);
        q.onupgradeneeded = () => { q.result.createObjectStore('kv'); };
        q.onsuccess = () => {
          const d = q.result;
          d.onversionchange = () => { d.close(); dbP = null; };
          res(d);
        };
        q.onerror = () => { rej(q.error); };
      } catch (e) {
        // Safari Private Browsing: indexedDB.open lanza SecurityError
        idbDisabled = true;
        rej(e);
      }
    });
    dbP.catch(() => { dbP = null; });
  }
  return dbP;
}

/**
 * Guarda un valor en IndexedDB
 */
export async function bdSet(k, v) {
  const d = await idb();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', 'readwrite');
    t.objectStore('kv').put(v, k);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}

/**
 * Lee un valor de IndexedDB
 */
export async function bdGet(k) {
  const d = await idb();
  return new Promise((res, rej) => {
    const q = d.transaction('kv').objectStore('kv').get(k);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

/**
 * Borra claves de IndexedDB
 */
export async function bdDel(ks) {
  const d = await idb();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', 'readwrite');
    const s = t.objectStore('kv');
    ks.forEach(k => s.delete(k));
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

/**
 * Lee todas las claves con un prefijo dado
 */
export async function bdAll(pre) {
  const d = await idb();
  return new Promise((res, rej) => {
    const out = {};
    const range = pre ? IDBKeyRange.bound(pre, pre + '￿') : undefined;
    const c = d.transaction('kv').objectStore('kv').openCursor(range);
    c.onsuccess = () => {
      const cur = c.result;
      if (cur) { out[cur.key] = cur.value; cur.continue(); }
      else res(out);
    };
    c.onerror = () => rej(c.error);
  });
}

/**
 * Lee JSON de localStorage con fallback seguro
 */
export function leerLista(k) {
  try {
    const v = JSON.parse(localStorage.getItem(k) || '[]');
    return Array.isArray(v) ? v.filter(m =>
      m && typeof m.n === 'string' && m.n && isFinite(m.la) && isFinite(m.lo)
    ) : [];
  } catch (e) { return []; }
}

/**
 * Guarda valor en localStorage con manejo de errores silencioso
 */
export function guardarLocal(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
}

/**
 * Lee valor de localStorage con parseo seguro
 */
export function leerLocal(k, def = null) {
  try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return def; }
}

/**
 * Borra clave de localStorage
 */
export function borrarLocal(k) {
  try { localStorage.removeItem(k); } catch (e) {}
}

/**
 * Guarda posición de ubicación
 */
export function guardarPosUbic(p, fecha) {
  try {
    if (!p || !isFinite(p.latitude) || !isFinite(p.longitude)) return;
    localStorage.setItem('ubiUltima', JSON.stringify({
      la: p.latitude, lo: p.longitude,
      al: (typeof p.altitude === 'number' && isFinite(p.altitude)) ? p.altitude : null,
      ac: (typeof p.accuracy === 'number' && isFinite(p.accuracy)) ? p.accuracy : null,
      t: fecha || Date.now()
    }));
  } catch (e) {}
}

/**
 * Recupera última posición guardada
 */
export function posGuardada() {
  try {
    const o = JSON.parse(localStorage.getItem('ubiUltima') || 'null');
    if (!o || !isFinite(o.la) || !isFinite(o.lo)) return null;
    if (!Number.isFinite(o.t) || Date.now() - o.t > 90 * 86400000) {
      localStorage.removeItem('ubiUltima');
      return null;
    }
    return {
      coords: {
        latitude: o.la, longitude: o.lo,
        accuracy: o.ac || 500, altitude: o.al,
        altitudeAccuracy: null, heading: null, speed: null
      },
      t: o.t, guardada: true
    };
  } catch (e) { return null; }
}