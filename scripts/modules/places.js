/* ============================================================
   Lugares de usuario: mis lugares, OSM extra, import/export
   ============================================================ */

import { getMIS, setMIS, getOSMX, setOSMX, getBDlisto, setBDlisto, getP, setP, getPkCentro, setPkCentro, getPkProx, setPkProx, getVerPicos, setVerPicos, getBD, setBD } from './state.js';
import { leerLista, bdGet, bdSet, idb } from './storage.js';

const claveLugares = 'lugaresUsuario';

/**
 * Carga lugares legados de localStorage
 */
export function lugaresLegados() {
  return { mis: leerLista('misLugares'), osm: leerLista('osmExtra') };
}

/**
 * Aplica lugares cargados al estado global
 */
export function aplicarLugares(datos) {
  setMIS(datos.mis);
  setOSMX(datos.osm);
  setBDlisto(true);
  setP(unir());
  // Reset búsqueda
  // setBuscarGridFirma(null); - no longer needed
  // setBuscarGridPueblos(null); - no longer needed
  // setBuscarClave(null); - no longer needed
  setPkCentro(null);
  setPkProx(0);
  if (getVerPicos()) cargarPicos();
  if (document.getElementById('anadir').style.display === 'flex') pintarLista();
  pintar();
}

/**
 * Muta lugares en IndexedDB (transacción atómica)
 */
export async function mutarLugares(cambio) {
  const db = await idb();
  const nuevos = await new Promise((resolve, reject) => {
    const t = db.transaction('kv', 'readwrite');
    const almacen = t.objectStore('kv');
    const q = almacen.get(claveLugares);
    let datos, error;
    q.onsuccess = () => {
      try {
        datos = q.result || lugaresLegados();
        cambio(datos);
        almacen.put(datos, claveLugares);
      } catch (e) { error = e; t.abort(); }
    };
    t.oncomplete = () => resolve(datos);
    t.onabort = () => reject(error || t.error || new Error('No se guardaron los lugares'));
  });
  aplicarLugares(nuevos);
  try { localStorage.removeItem('misLugares'); localStorage.removeItem('osmExtra'); } catch (e) {}
}

/**
 * Clave única para lugar de usuario
 */
export function claveLugarUsuario(m) {
  return [normNombre(m.n), m.pk ? 'pico' : m.t, Number(m.la).toFixed(5), Number(m.lo).toFixed(5)].join('|');
}

/**
 * Filtra lugares nuevos (no duplicados)
 */
export function nuevosLugares(actuales, entrantes) {
  const claves = new Set(actuales.map(claveLugarUsuario));
  return entrantes.filter(m => {
    const k = claveLugarUsuario(m);
    if (claves.has(k)) return false;
    claves.add(k); return true;
  });
}

/**
 * Normaliza nombre para comparación
 */
const normCache = new Map();
export function normNombre(n) {
  const k = String(n || '').toLowerCase();
  if (normCache.has(k)) return normCache.get(k);
  const r = k.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  if (normCache.size >= 180000) normCache.delete(normCache.keys().next().value);
  normCache.set(k, r);
  return r;
}

/**
 * Lugares añadidos (mis + OSM)
 */
export function agregados() {
  return getMIS().concat(getOSMX());
}

/**
 * Mis pueblos (sin picos) para fusión con base
 */
export function misPueblos() {
  return agregados().filter(m => !m.pk).map(m => [m.n, m.la, m.lo, m.t || 'hamlet']);
}

/**
 * Mis picos
 */
export function misPicos() {
  return agregados().filter(m => m.pk && isFinite(m.e) && m.e > 0).map(m => [m.n, m.la, m.lo, m.e]);
}

// Carga inicial de localStorage (migración a IndexedDB)
setMIS(leerLista('misLugares'));
setOSMX(leerLista('osmExtra'));
bdGet(claveLugares).then(datos => { if (datos) aplicarLugares(datos); }).catch(() => {});

