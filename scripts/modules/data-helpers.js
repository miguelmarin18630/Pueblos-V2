/* ============================================================
   Data helpers: catálogo parsing, IndexedDB cache, versioning
   ============================================================ */

import { getVERSION_DATOS, getNombreCacheDatos, getClavesDatos, getUrlDatos, getAlTenerBase, setAlTenerBase, getBD, getBDlisto, setBDlisto, getP, setP } from './state.js';
import { bdGet, bdSet, bdDel, bdAll, idb } from './storage.js';
import { fetchT } from './network.js';

let limpiezaP = null, cargaBaseP = null, bdVersion = null;

/**
 * Limpia datos de versiones anteriores
 */
export async function limpiarDatosViejos() {
  if (bdVersion !== null) return bdVersion;
  if (!limpiezaP) limpiezaP = (async () => {
    try {
      if (await bdGet('catalogoVersion') !== getVERSION_DATOS()) {
        const antiguas = await bdAll('dem3:');
        await bdDel(['pueblosParseados', 'picos', 'elevP', 'demIdx3'].concat(Object.keys(antiguas)));
        await bdSet('catalogoVersion', getVERSION_DATOS());
      }
      bdVersion = true;
    } catch (e) { bdVersion = false; }
    return bdVersion;
  })();
  return limpiezaP;
}

/**
 * Lee datos (con caché SW)
 */
export async function leerDatos(archivo, lector) {
  const url = getUrlDatos(archivo);
  if (window.caches) {
    try {
      const cache = await caches.open(getNombreCacheDatos());
      const guardado = await cache.match(url);
      if (guardado) return await lector(guardado);
    } catch (e) {}
  }
  return fetchT(url, null, 20000, lector);
}

/**
 * Lee catálogo (pueblos.js o picos.js)
 */
export function leerCatalogo(archivo, nombre) {
  return leerDatos(archivo, r => r.text()).then(texto => {
    const inicio = texto.indexOf('window.' + nombre + '=');
    if (inicio < 0) throw new Error('Formato de catálogo desconocido');
    return JSON.parse(texto.slice(texto.indexOf('=', inicio) + 1).trim().replace(/;$/, ''));
  });
}

/**
 * Parsea líneas de catálogo (formato lat|lon|nombre|tipo)
 */
export function parseLineas(txt, all) {
  txt.split('\n').forEach(l => {
    const c = l.split('|');
    if (c.length < 4) return;
    const la = parseFloat(c[0]), lo = parseFloat(c[1]);
    const pl = c[c.length - 1].trim();
    const nom = c.slice(2, -1).join('|').trim();
    if (isNaN(la) || isNaN(lo) || !nom) return;
    all[nom + '|' + la.toFixed(4) + '|' + lo.toFixed(4)] = [nom, la, lo, pl];
  });
}

/**
 * Espera ms milisegundos
 */
export function esperar(ms) {
  return new Promise(r => setTimeout(r, ms));
}

/**
 * Actualiza los contadores de localidades y picos en la UI
 */
export function actualizarConteos() {
  const el = document.getElementById('cnt');
  if (!el) return;
  if (!baseLista()) { el.textContent = 'Localidades de España'; return }
  const np = contarLocalidades(), nk = contarPicosBase();
  let t = 'Base de datos: ' + np.toLocaleString('es-ES') + ' localidades';
  if (nk === null) t += pkBaseErr ? ' · picos no disponibles.' : '';
  else if (nk > 0) t += ' y ' + nk.toLocaleString('es-ES') + ' picos.';
  else t += ' · picos no disponibles.';
  el.textContent = t;
}

/**
 * Verifica si la base de datos está lista
 */
export function baseLista() {
  return !!(getBD() && getBD().length);
}

/**
 * Cuenta localidades en la base activa
 */
export function contarLocalidades() {
  const baseArr = getBD() && getBD().length ? getBD() : (getBASE() || []);
  return baseArr.length;
}

/**
 * Cuenta picos en la base
 */
export function contarPicosBase() {
  return getPKALL() ? getPKALL().length : null;
}

