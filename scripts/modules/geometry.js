/* ============================================================
   Geometría y utilidades básicas
   Funciones puras sin dependencias externas
   ============================================================ */

// Constante de curvatura terrestre (con refracción estándar)
export const CURVATURA = 1 / 14.6e6;
export const R = Math.PI / 180;

// Colores por tipo de localidad (ciudad / pueblo / aldea); el verde queda para los picos
export const COL = { city: '#fb7185', town: '#fbbf24', village: '#fbbf24', hamlet: '#38bdf8', isolated_dwelling: '#38bdf8' };
export const COLPK = '#34d399';

// Tipos de etiqueta para UI
export const TIPO_ETQ = { city: 'Ciudad', town: 'Villa o ciudad pequeña', village: 'Pueblo', hamlet: 'Aldea', isolated_dwelling: 'Caserío', peak: 'Pico' };

// Distancias escalonadas para el panorama (km)
export const DS = [0.3, 0.6, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 23, 26, 29, 32, 35, 40, 48, 56, 64, 72, 80];

// Cuadrícula espacial para búsqueda rápida (0.1° ~ 11 km)
export const GRID = 0.1;

// Caché para normalización de nombres
const normCache = new Map();

/**
 * Normaliza un nombre (minúsculas, sin acentos, espacios normalizados)
 */
export function normNombre(n) {
  const k = String(n || '').toLowerCase();
  if (normCache.has(k)) return normCache.get(k);
  const r = k.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  if (normCache.size >= 180000) normCache.delete(normCache.keys().next().value);
  normCache.set(k, r);
  return r;
}

/**
 * Clave de celda de cuadrícula
 */
function gridKey(i, j) {
  return i * 4000 + j;
}

/**
 * Crea índice de cuadrícula para una lista de lugares [nombre, lat, lon, tipo...]
 */
export function crearCuadricula(lista) {
  const grid = new Map();
  lista.forEach(q => {
    const k = gridKey(Math.floor(q[1] / GRID), Math.floor(q[2] / GRID));
    const celda = grid.get(k);
    if (celda) celda.push(q); else grid.set(k, [q]);
  });
  return grid;
}

/**
 * Consulta una cuadrícula existente para obtener candidatos en un rectángulo
 */
export function consultarCuadricula(grid, la, lo, dLa, dLo) {
  const out = [];
  const i0 = Math.floor((la - dLa) / GRID), i1 = Math.floor((la + dLa) / GRID);
  const j0 = Math.floor((lo - dLo) / GRID), j1 = Math.floor((lo + dLo) / GRID);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const celda = grid.get(gridKey(i, j));
    if (celda) for (let n = 0; n < celda.length; n++) out.push(celda[n]);
  }
  return out;
}

/**
 * Color según tipo de localidad
 */
export function colorDe(q) {
  return COL[q.t] || COL.city;
}

/**
 * Índice en DS para una distancia dada
 */
export function nJ(a) {
  let n = 0;
  while (n < DS.length && DS[n] <= a + 0.001) n++;
  return n;
}

/**
 * Clave para elevC
 */
export function ek(p) {
  return p.la.toFixed(4) + ',' + p.lo.toFixed(4);
}

/**
 * Rumbo entre dos puntos (grados, 0-360)
 * @param {number} a - latitud origen
 * @param {number} b - longitud origen
 * @param {number} c - latitud destino
 * @param {number} d - longitud destino
 * @returns {number} rumbo en grados
 */
export function brg(a, b, c, d) {
  const L = (d - b) * R;
  const y = Math.sin(L) * Math.cos(c * R);
  const x = Math.cos(a * R) * Math.sin(c * R) - Math.sin(a * R) * Math.cos(c * R) * Math.cos(L);
  return (Math.atan2(y, x) / R + 360) % 360;
}

/**
 * Distancia entre dos puntos (km, fórmula haversine)
 */
export function dst(a, b, c, d) {
  const p = (c - a) * R;
  const q = (d - b) * R;
  const h = Math.sin(p / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin(q / 2) ** 2;
  return 12742 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Diferencia angular mínima entre dos rumbos (0-180)
 */
export function dif(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/**
 * Normaliza ángulo al rango [-180, 180]
 */
export function envolver(x) {
  return ((x % 360) + 540) % 360 - 180;
}

/**
 * Escapa HTML para prevenir XSS
 */
export function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

/**
 * Radio aparente de un pueblo en grados según su tipo y distancia
 * @param {string} t - tipo: city, town, village, hamlet, isolated_dwelling
 * @param {number} dk - distancia en km
 * @returns {number} radio en grados
 */
export function radPueblo(t, dk) {
  const km = t === 'city' ? 2.5 : t === 'town' ? 1.2 : t === 'village' ? 0.6 : 0.35;
  return dk > 0 ? Math.atan(km / dk) / R : 0;
}

/**
 * Acorta nombres largos para etiquetas, cortando por palabra completa
 * @param {string} n - nombre
 * @param {number} max - longitud máxima
 * @returns {string} nombre acortado con … si se recortó
 */
export function rotular(n, max) {
  n = String(n || '').trim();
  if (n.length <= max) return n;
  let c = n.slice(0, max + 1);
  const sp = c.lastIndexOf(' ');
  c = sp >= Math.floor(max * 0.55) ? n.slice(0, sp) : n.slice(0, max);
  return c.replace(/[\s,;:.\-–—]+$/, '') + '…';
}

/**
 * Nombre del punto cardinal para un rumbo
 */
export function puntoCardinal(grados) {
  const RUMBO_PUNTOS = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SO'], [270, 'O'], [315, 'NO']];
  return RUMBO_PUNTOS[Math.round(grados / 45) % 8][1];
}

/**
 * Formatea distancia en km/m
 */
export function fmtKm(d) {
  return d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(d < 10 ? 1 : 0) + ' km';
}

/**
 * Punto a una distancia y rumbo desde un origen
 */
export function lugarDesde(la, lo, az, km) {
  const c = Math.max(0.05, Math.cos(la * R));
  return [la + km * Math.cos(az * R) / 111.32, lo + km * Math.sin(az * R) / (111.32 * c)];
}

/**
 * Plural simple
 */
export function plural(n, s, p) {
  return n + ' ' + (n === 1 ? s : p);
}

/**
 * Formatea offset de calibración
 */
export function fmtOff(o) {
  return (o > 0 ? '+' : '') + Math.round(o) + '°';
}

/**
 * Formatea declinación
 */
export function fmtDec(o) {
  return (o > 0 ? '+' : '') + o.toFixed(1).replace('.', ',') + '°';
}

/**
 * Formatea campo de visión
 */
export function fmtFov(v) {
  return v.toFixed(1).replace('.', ',') + '°';
}

/**
 * Formatea zoom
 */
export function fmtZoom(z) {
  return 'Zoom ×' + String(parseFloat(z.toFixed(1))).replace('.', ',');
}

/**
 * Calcula la distancia focal efectiva en píxeles
 * @param {number} zoom - nivel de zoom actual
 * @param {number} stabEsc - escala del estabilizador
 * @returns {number} distancia focal efectiva en píxeles
 */
export function fEff(zoom = 1, stabEsc = 1) {
  const v = document.getElementById('cam');
  if (!v || !v.videoWidth) return 1000;
  const W = innerWidth, H = innerHeight;
  const vw = v.videoWidth, vh = v.videoHeight;
  const s = vw ? Math.max(W / vw, H / vh) : 1;
  const fov = 69.4; // FOVDEF
  const fv = vw ? s * Math.max(vw, vh) / 2 / Math.tan(fov / 2 * Math.PI / 180) : H / 2 / Math.tan(fov / 2 * Math.PI / 180);
  return fv * zoom * stabEsc;
}