/* ============================================================
   Relieve: panorama, alturas, visibilidad
   ============================================================ */

import { CURVATURA, R, envolver, brg, dst, DS, nJ, ek } from './geometry.js';
import { getHd, getPitF } from './compass.js';
import { bdGet, bdSet, bdDel, idb } from './storage.js';
import { omLibres, omCupo, viaOM, valida, RESERVA_ELEV } from './network.js';
import { getUsarRelieve, getDEMLOC, getVisBusc, getCacheV, getPos, getAlcance, BUSCAR_KM } from './state.js';

// Estado del relieve
export let DEMLOC = null;
export let demLocalP = null;
export let panGen = 0;
export let pan = null;
export let panEnCurso = false;
export let panBloq = 0;
export let elevC = {};
export let colaE = {};
export let pidiendoE = false;
export let fuenteRel = '';
export let errRel = '';
export let bloqRel = 0;
export let omUso = [];

// Horizonte para búsqueda
export let horRayos = {};
export let horClave = '';

// Caché de relieve en memoria (LRU simple)
const demC = {};

/**
 * Carga el archivo de relieve local (data/relieve.bin)
 */
export async function cargarRelieve(leerDatos) {
  if (DEMLOC || demLocalP) return demLocalP;
  if (typeof DecompressionStream === 'undefined') return null;

  demLocalP = leerDatos('data/relieve.bin', r => r.arrayBuffer())
    .then(descomprimirRelieve)
    .then(datos => { DEMLOC = datos; relieveListo(); return true; })
    .catch(() => false)
    .finally(() => { demLocalP = null; });
  return demLocalP;
}

/**
 * Descomprime el archivo de relieve (usa Worker si está disponible)
 */
export function descomprimirRelieve(buf) {
  if (typeof Worker === 'undefined') return decodificarRelieve(buf);
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker('scripts/relieve-worker.js?v=74'); }
    catch (error) { resolve(decodificarRelieve(buf)); return }
    const timer = setTimeout(() => { w.terminate(); reject(new Error('Tiempo de preparación agotado')); }, 20000);
    function fin() { clearTimeout(timer); w.terminate(); }
    w.onmessage = e => { fin(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.relieve); };
    w.onerror = () => { fin(); resolve(decodificarRelieve(buf)); };
    w.postMessage(buf);
  });
}

/**
 * Decodifica el formato de relieve (compartido con relieve-worker.js)
 */
export async function decodificarRelieve(buffer) {
  const flujo = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('deflate'));
  const bytes = await new Response(flujo).arrayBuffer();
  const largo = new DataView(bytes).getUint32(0, true);
  const cabecera = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, largo)));
  const inicio = 4 + largo;
  const total = cabecera.b.reduce((c, b) => c + b.r * b.c, 0);

  if (total * 2 + inicio !== bytes.byteLength || !(cabecera.s > 0)) throw new Error('Relieve incompleto');
  const bajos = new Uint8Array(bytes, inicio, total);
  const altos = new Uint8Array(bytes, inicio + total, total);
  let offset = 0;
  const bloques = cabecera.b.map(bloque => {
    const datos = new Int16Array(bloque.r * bloque.c);
    for (let fila = 0; fila < bloque.r; fila++) {
      let altura = 0;
      const filaBase = fila * bloque.c;
      for (let columna = 0; columna < bloque.c; columna++) {
        const indice = filaBase + columna;
        altura = (altura + ((altos[offset + indice] << 8) | bajos[offset + indice])) << 16 >> 16;
        datos[indice] = altura;
      }
    }
    offset += datos.length;
    return { ...bloque, d: datos };
  });
  return { s: cabecera.s, b: bloques };
}

/**
 * Se ejecuta cuando el relieve local está listo
 */
export function relieveListo() {
  bloqRel = 0; panBloq = 0; pan = null; panEnCurso = false; panGen++;
  // horRayos, horClave se resetean en search.js
  limpiarDemRed();
}

/**
 * Limpia relieve de red antiguo de IndexedDB
 */
export function limpiarDemRed() {
  try {
    if (localStorage.getItem('relieveArchivo')) return;
    localStorage.setItem('relieveArchivo', '1');
  } catch (e) { return }
  setTimeout(async () => {
    try {
      const d = await idb();
      await new Promise(res => {
        const t = d.transaction('kv', 'readwrite');
        const st = t.objectStore('kv');
        const c = st.openCursor();
        c.onsuccess = () => {
          const cur = c.result;
          if (cur) { if (/^dem3:|^demIdx3$/.test(String(cur.key))) st.delete(cur.key); cur.continue(); }
        };
        t.oncomplete = res; t.onerror = res; t.onabort = res;
      });
    } catch (e) {}
  }, 8000);
}

/**
 * Altura en (la, lo) por interpolación bilineal desde el archivo local
 * @returns {number|null} altura en metros o null si fuera de cobertura
 */
export function elevLocal(la, lo) {
  const DEMLOC = getDEMLOC();
  if (!DEMLOC) return null;
  for (const k of DEMLOC.b) {
    const s = DEMLOC.s;
    const fi = (k.n - la) / s - 0.5, fj = (lo - k.w) / s - 0.5;
    if (fi < -0.5 || fj < -0.5 || fi > k.r - 0.5 || fj > k.c - 0.5) continue;
    const i = Math.min(Math.max(Math.floor(fi), 0), k.r - 2);
    const j = Math.min(Math.max(Math.floor(fj), 0), k.c - 2);
    const ty = Math.min(Math.max(fi - i, 0), 1), tx = Math.min(Math.max(fj - j, 0), 1);
    const c = k.c, d = k.d;
    const a = d[i * c + j], b = d[i * c + j + 1], e = d[(i + 1) * c + j], f = d[(i + 1) * c + j + 1];
    return Math.round((a * (1 - tx) + b * tx) * (1 - ty) + (e * (1 - tx) + f * tx) * ty);
  }
  return null;
}

/**
 * Obtiene altitudes para una lista de coordenadas (usa archivo local + Open-Meteo)
 */
export async function altitudes(lats, lons) {
  const alturas = new Array(lats.length);
  const faltan = [];
  for (let i = 0; i < lats.length; i++) {
    const h = elevLocal(Number(lats[i]), Number(lons[i]));
    if (h === null) faltan.push(i);
    else alturas[i] = h;
  }
  if (!faltan.length) { errRel = ''; return { h: alturas, f: 'relieve incluido' }; }
  if (Date.now() < bloqRel) return null;
  try {
    if (!omCupo(faltan.length)) throw new Error('cupo por minuto agotado');
    omUso.push([Date.now(), faltan.length]);
    const a = await viaOM(faltan.map(k => lats[k]), faltan.map(k => lons[k]));
    faltan.forEach((k, j) => { alturas[k] = a.h[j]; });
    errRel = ''; return { h: alturas, f: a.f };
  } catch (e) {
    errRel = 'Open-Meteo: ' + motivoErr(e);
    bloqRel = Date.now() + (/hourly/i.test(e.message) ? 600000 : 25000);
    return null;
  }
}

/**
 * Construye el panorama de relieve (abanico de rayos)
 */
export async function construirPano(pos, usarRelieve, alcance, leerDatos, omLibresFn) {
  if (!usarRelieve || panEnCurso || Date.now() < panBloq || !pos) return;
  panEnCurso = true;
  if (!DEMLOC && !window.relieveIntentado) {
    window.relieveIntentado = true;
    await cargarRelieve(leerDatos);
    if (!pos || !usarRelieve) { panEnCurso = false; return; }
    if (DEMLOC) return;
  }

  const gen = ++panGen;
  const q = 0.005;
  const la = Math.round(pos.latitude / q) * q;
  const lo = Math.round(pos.longitude / q) * q;
  const cel = Math.round(pos.latitude / q) + ',' + Math.round(pos.longitude / q);
  const k0 = Math.round(getHd() / 2.5) - 18;
  const dem = await demGet(cel);
  const nj = nJ(alcance);
  const libre = DEMLOC ? 1e9 : Math.max(0, omLibresFn() - RESERVA_ELEV);

  function rayos(paso) { const a = []; for (let n = 0; n < 37; n += paso) a.push(((k0 + n) % 144 + 144) % 144); return a; }
  function faltan(paso) {
    const a = []; if (dem.o === undefined) a.push('o');
    rayos(paso).forEach(k => {
      for (let n = 0; n < nj; n++) if (dem[k + '|' + n] === undefined) a.push(k + '|' + n);
    });
    return a;
  }

  let pasoPan = 0, falta = [], ks = [];
  for (let pp = 1; pp <= 3; pp++) {
    const fpp = faltan(pp);
    if (fpp.length <= libre) { pasoPan = pp; falta = fpp; ks = rayos(pp); break; }
  }
  if (!pasoPan) {
    if (gen === panGen) {
      panEnCurso = false; panBloq = Date.now() + 20000;
      return { progress: 'Cuota de relieve agotada; reintentando…' };
    }
    return;
  }

  function pt(id) { const s = id.split('|'); const az = s[0] * 2.5, d = DS[+s[1]]; return [la + d * Math.cos(az * R) / 111.32, lo + d * Math.sin(az * R) / (111.32 * Math.cos(la * R))]; }

  let total = falta.length, hecho = 0, nLote = 0, ok = true, fuente = '', alcA = alcance;
  while (falta.length && ok && pos) {
    const lote = falta.splice(0, 100);
    const lats = [], lons = [];
    lote.forEach(id => { const p = id === 'o' ? [la, lo] : pt(id); lats.push(p[0].toFixed(5)); lons.push(p[1].toFixed(5)); });
    const al = await altitudes(lats, lons);
    if (!al) { ok = false; break; }
    fuente = al.f;
    lote.forEach((id, n) => { dem[id] = al.h[n]; });
    hecho += lote.length;
    if (++nLote % 5 === 0 && al.f !== 'relieve incluido') await demGuardar(cel, dem);
  }
  if (hecho > 0 && fuente !== 'relieve incluido') await demGuardar(cel, dem);
  if (gen !== panGen) return;
  panEnCurso = false;
  if (!ok || !pos) { panBloq = Date.now() + 30000; return; }

  const gps = pos.altitude;
  const H0 = (typeof gps === 'number' && gps > dem.o + 150) ? gps : dem.o + 2;
  const azs = [], M = [], S = [];
  ks.forEach(k => {
    azs.push(k * 2.5); let m = -9, fila = [];
    for (let j = 0; j < nj; j++) {
      const dm = DS[j] * 1000;
      const ang = Math.atan2(dem[k + '|' + j] - H0 - dm * dm * CURVATURA, dm);
      if (ang > m) m = ang; fila.push(m);
    }
    M.push(fila); S.push(m);
  });
  pan = { la, lo, c: azs[Math.floor(azs.length / 2)], az: azs, M, S, H0, cel, alc: alcA, paso: pasoPan, t: Date.now() };
  fuenteRel = (fuente || 'memoria del móvil') + ', panorama'; errRel = '';
}

/**
 * Reintenta el panorama tras un tiempo
 */
export function reintentarPano(ms) {
  ms = Math.max(ms, bloqRel - Date.now() + 1000);
  panBloq = Date.now() + ms;
  setTimeout(() => { panBloq = 0; }, ms + 250);
}

/**
 * Comprueba si un pueblo/pico se ve desde la posición actual (panVis)
 * @returns {true|false|null|undefined} true=visible, false=tapado, null=fuera de panorama, undefined=sin datos
 */
export function panVis(p) {
  if (!window.usarRelieve) return true;
  if (Date.now() < panBloq) return null;
  if (!pan) return undefined;
  const az = brg(pan.la, pan.lo, p.la, p.lo);
  const dk = dst(pan.la, pan.lo, p.la, p.lo);
  const f = panIdx(az);
  if (dk > pan.alc || dk < 0.4 || f < 0 || f > pan.az.length - 1) return null;
  const e = (typeof p.e === 'number') ? p.e : elevC[ek(p)];
  if (e === undefined) { pedirElev(p); return undefined; }
  if (e === null) return null;
  const i = Math.floor(f), j2 = Math.min(i + 1, pan.az.length - 1), t = f - i;
  let j = -1;
  for (let k = 0; k < DS.length && DS[k] < dk - 0.05; k++) j = k;
  if (j < 0) return true;
  const occ = pan.M[i][j] * (1 - t) + pan.M[j2][j] * t;
  const dm = dk * 1000;
  return Math.atan2(e + 10 - pan.H0 - dm * dm * CURVATURA, dm) >= occ - 0.004;
}

/**
 * Índice en el array de azimuts del panorama
 */
export function panIdx(az) {
  return (envolver(az - pan.c) + 45) / (2.5 * (pan.paso || 1));
}

/**
 * Pide elevación de un pueblo (cola para Open-Meteo)
 */
export function pedirElev(p) {
  colaE[ek(p)] = [p.la, p.lo];
  if (!pidiendoE) { pidiendoE = true; setTimeout(vaciarElev, 200); }
}

/**
 * Vacía la cola de elevaciones pendientes
 */
export async function vaciarElev(omLibresFn, bloqRelRef) {
  const libres = omLibresFn();
  if (libres < 1 || Date.now() < bloqRelRef) {
    pidiendoE = false;
    if (Object.keys(colaE).length) setTimeout(() => { if (!pidiendoE) { pidiendoE = true; vaciarElev(omLibresFn, bloqRelRef); } }, 4000);
    return;
  }
  const ks = Object.keys(colaE).slice(0, Math.min(100, libres));
  const lats = [], lons = [];
  ks.forEach(k => { lats.push(colaE[k][0].toFixed(5)); lons.push(colaE[k][1].toFixed(5)); });
  if (ks.length) {
    const al = await altitudes(lats, lons);
    ks.forEach((k, i) => {
      delete colaE[k];
      if (al) { elevC[k] = al.h[i]; if (typeof al.h[i] === 'number' && al.f !== 'relieve incluido') elevS[k] = al.h[i]; }
      else { elevC[k] = null; setTimeout(() => { delete elevC[k]; }, 30000); }
    });
    if (al && al.f !== 'relieve incluido') elevGuardar();
  }
  pidiendoE = false;
  if (Object.keys(colaE).length) { pidiendoE = true; setTimeout(vaciarElev, 200); }
}

// Caché persistente de elevaciones de pueblos
const elevS = {};
let elevTim = 0;

export async function elevCargar() {
  try {
    await limpiarDatosViejos();
    const o = await bdGet('elevP');
    if (o && o.d) { for (const k in o.d) { if (elevC[k] === undefined) elevC[k] = o.d[k]; elevS[k] = o.d[k]; } }
  } catch (e) {}
}

export function elevGuardar() {
  clearTimeout(elevTim);
  elevTim = setTimeout(async () => {
    try {
      const ks = Object.keys(elevS);
      if (ks.length > 30000) ks.slice(0, ks.length - 25000).forEach(k => { delete elevS[k]; });
      await bdSet('elevP', { d: elevS });
    } catch (e) {}
  }, 4000);
}

/**
 * Carga índice de relieve desde IndexedDB
 */
export async function cargarDemIdx() {
  const d = await bdGet('demIdx3');
  return d || {};
}

/**
 * Obtiene datos de relieve de una celda (memoria + IndexedDB)
 */
export async function demGet(c) {
  if (demC[c]) return demC[c];
  const d = await bdGet('dem3:' + c);
  demC[c] = d || {};
  return demC[c];
}

/**
 * Guarda datos de relieve de una celda en IndexedDB
 */
export async function demGuardar(c, obj) {
  try {
    const idx = await cargarDemIdx();
    await bdSet('dem3:' + c, { t: Date.now(), d: obj });
    idx[c] = Date.now();
    const ks = Object.keys(idx);
    if (ks.length > 1500) {
      const viejas = ks.sort((a, b) => idx[a] - idx[b]).slice(0, ks.length - 1500 + 100);
      viejas.forEach(k => { delete idx[k]; delete demC[k]; });
      await bdDel(viejas.map(k => 'dem3:' + k));
    }
    await bdSet('demIdx3', idx);
  } catch (e) {}
}

/**
 * Limpia relieve antiguo de IndexedDB
 */
export async function limpiarDemAntiguo() {
  try {
    const d = await idb();
    await new Promise(res => {
      const t = d.transaction('kv', 'readwrite');
      const st = t.objectStore('kv');
      const c = st.openKeyCursor(IDBKeyRange.bound('dem', 'dem:￿'));
      c.onsuccess = () => {
        const cur = c.result;
        if (cur) { if (/^dem:|^dem2:|^demIdx2?$/.test(String(cur.key))) st.delete(cur.key); cur.continue(); }
      };
      t.oncomplete = res; t.onerror = res; t.onabort = res;
    });
  } catch (e) {}
}

/**
 * Interpolación del horizonte entre dos rayos
 */
export function Smod(az) {
  const f = panIdx(az);
  if (f < 0 || f > pan.az.length - 1) return null;
  const i = Math.floor(f), j = Math.min(i + 1, pan.az.length - 1), t = f - i;
  return pan.S[i] * (1 - t) + pan.S[j] * t;
}

/**
 * Altitud del horizonte en la posición del observador
 */
export function horizonteH0(P0) {
  const g = elevLocal(P0.latitude, P0.longitude);
  if (g === null) return null;
  const pos = getPos();
  const gps = (pos && P0 === pos) ? pos.altitude : null;
  return (typeof gps === 'number' && gps > g + 150) ? gps : g + 2;
}

/**
 * Calcula el rayo de horizonte para un ángulo dado (cada 2.5°)
 */
export function rayoHorizonte(k, P0) {
  const hc = P0.latitude.toFixed(4) + ',' + P0.longitude.toFixed(4) + '|' + BUSCAR_KM;
  if (hc !== horClave) { horRayos = {}; horClave = hc; }
  if (horRayos[k]) return horRayos[k];
  const H0 = horizonteH0(P0);
  if (H0 === null) return null;
  const az = k * 2.5;
  const n = nJ(BUSCAR_KM);
  const fila = [];
  let m = -9;
  for (let i = 0; i < n; i++) {
    const d = DS[i];
    const v = elevLocal(P0.latitude + d * Math.cos(az * R) / 111.32, P0.longitude + d * Math.sin(az * R) / (111.32 * Math.cos(P0.latitude * R)));
    if (v === null) return null;
    const ang = Math.atan2(v - H0 - Math.pow(d * 1000, 2) / 14.6e6, d * 1000);
    if (ang > m) m = ang;
    fila.push(m);
  }
  horRayos[k] = fila;
  return fila;
}

// Se reexporta desde geometry.js para compatibilidad
export { CURVATURA, R, envolver, brg, dst, DS, nJ, ek } from './geometry.js';

/**
 * Comprueba si un lugar es visible según el relieve
 * @param {Object} P0 - posición del observador {latitude, longitude, altitude}
 * @param {Object} p - lugar {la, lo, e?, k}
 * @returns {boolean} true si es visible
 */
export function buscarVisible(P0, p) {
  if (!getUsarRelieve() || !P0 || !(p.k > 0.4)) return true;
  const DEMLOC = getDEMLOC();
  if (!DEMLOC) {
    const cacheV = getCacheV();
    const cv = P0 ? cacheV[clave(p, P0)] : undefined;
    return cv !== false;
  }
  const visBusc = getVisBusc();
  const kc = P0.latitude.toFixed(4) + ',' + P0.longitude.toFixed(4) + '>' + p.la.toFixed(4) + ',' + p.lo.toFixed(4) + (typeof p.e === 'number' ? '^' + Math.round(p.e) : '');
  if (visBusc[kc] !== undefined) return visBusc[kc];
  if (Object.keys(visBusc).length > 20000) { for (const k in visBusc) delete visBusc[k]; }
  const j = nJ(p.k) - 1;
  if (j < 0) { visBusc[kc] = true; return true; }
  if (j >= DS.length) j = DS.length - 1;
  const f = brg(P0.latitude, P0.longitude, p.la, p.lo) / 2.5;
  const i = Math.floor(f) % 144;
  const i2 = (i + 1) % 144;
  const t = f - Math.floor(f);
  const A = rayoHorizonte(i, P0);
  const B = rayoHorizonte(i2, P0);
  const H0 = horizonteH0(P0);
  if (!A || !B || H0 === null) { visBusc[kc] = true; return true; }
  const e = (typeof p.e === 'number' && p.e > 0) ? p.e : elevLocal(p.la, p.lo);
  if (e === null) { visBusc[kc] = true; return true; }
  const D = p.k * 1000;
  const occ = A[j] * (1 - t) + B[j] * t;
  const r = Math.atan2(e + 10 - H0 - D * D / 14.6e6, D) >= occ - 0.004;
  visBusc[kc] = r;
  return r;
}

function clave(p, P0) {
  return p.n + '|' + p.la.toFixed(3) + '|' + p.lo.toFixed(3) + '|' + Math.round((P0 && P0.latitude) / 0.01) + ',' + Math.round((P0 && P0.longitude) / 0.01) + '|' + Math.round((P0 && P0.altitude || 0) / 300);
}