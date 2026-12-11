/* ============================================================
   Red: fetch con timeout, Overpass, Open-Meteo
   ============================================================ */

// Plazo único para recibir cabeceras y leer el cuerpo
export async function fetchT(url, opciones, plazo, leer) {
  const control = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const temporizador = control ? setTimeout(() => control.abort(), plazo || 15000) : 0;
  try {
    const respuesta = await fetch(url, Object.assign({}, opciones, control ? { signal: control.signal } : {}));
    if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
    return await leer(respuesta);
  } finally {
    clearTimeout(temporizador);
  }
}

// Cupo de Open-Meteo (máx 600/min, nos quedamos en 520)
export let omUso = [];
export const RESERVA_ELEV = 100;

export function omLibres() {
  const t = Date.now();
  omUso = omUso.filter(e => t - e[0] < 60000);
  return Math.max(0, 520 - omUso.reduce((s, e) => s + e[1], 0));
}

export function omCupo(n) { return omLibres() >= n; }

// Open-Meteo elevation API
export async function viaOM(lats, lons) {
  const j = await fetchT(
    'https://api.open-meteo.com/v1/elevation?latitude=' + lats.join(',') + '&longitude=' + lons.join(','),
    null, 15000, r => r.json()
  );
  if (valida(j.elevation, lats.length)) return { h: j.elevation, f: 'Open-Meteo' };
  throw new Error(j.reason || 'respuesta de elevación inválida');
}

export function valida(h, n) {
  return h && h.length === n && h.every(x => typeof x === 'number' && isFinite(x));
}

// Overpass mirrors (secuenciales, no en paralelo)
export const OVERPASS_SV = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter'
];

/**
 * Pide a Overpass probando espejos secuencialmente
 */
export async function pedirOverpass(q, parsear, ms) {
  const fallos = [];
  let consultaVacia = false;

  async function intentar(i) {
    if (i >= OVERPASS_SV.length) {
      if (consultaVacia) return [];
      try { console.info('[Overpass] ' + fallos.join(' · ')); } catch (e) {}
      throw new Error('los servidores públicos no responden ahora mismo; inténtalo de nuevo en unos minutos');
    }
    const u = OVERPASS_SV[i];
    try {
      const t = await fetchT(u, { method: 'POST', body: new URLSearchParams({ data: q }) }, ms, async r => {
        const cuerpo = await r.text();
        const ini = cuerpo.trimStart();
        if ((r.headers.get('content-type') || '').includes('text/html') || ini.startsWith('<') || /^\{\s*"error"/i.test(ini)) {
          throw new Error('el servidor devolvió una página en lugar del catálogo');
        }
        return cuerpo;
      });
      const datos = parsear(t);
      if (datos.length) return datos;
      if (t.trim()) throw new Error('formato de catálogo desconocido');
      consultaVacia = true;
    } catch (e) { fallos.push(new URL(u).host + ': ' + motivoErr(e)); }
    return intentar(i + 1);
  }
  return intentar(0);
}

/**
 * Extrae mensaje de error legible
 */
export function motivoErr(e) {
  const m = e && e.message || '', n = e && e.name || '';
  if (/abort/i.test(n) || /abort/i.test(m)) return 'tiempo agotado';
  if (/^HTTP 5\d\d/.test(m)) return 'el servidor está saturado';
  if (/^HTTP 4\d\d/.test(m)) return 'el servidor rechazó la consulta';
  if (/limit exceeded|too many requests|429/i.test(m)) return 'límite de consultas alcanzado, se reintenta solo';
  if (m && m !== 'Load failed' && m !== 'Failed to fetch') return m;
  return 'sin conexión o bloqueado';
}

/**
 * Parsea respuesta OSM (CSV con |)
 */
export function parseOSM(t) {
  const out = [];
  t.split('\n').forEach(l => {
    l = l.trim(); if (!l) return;
    const k = l.split('|');
    if (k.length < 5) return;
    const la = parseFloat(k[0]), lo = parseFloat(k[1]);
    const n = (k[2] || '').trim(), pl = (k[3] || '').trim(), nat = (k[4] || '').trim();
    if (!isFinite(la) || !isFinite(lo) || !n) return;
    if (nat === 'peak') {
      const e = parseFloat(String(k[5] || '').replace(',', '.'));
      out.push({ n, la, lo, pk: 1, e: isFinite(e) && e > 0 ? Math.round(e) : 0 });
    } else if (pl) {
      out.push({ n, la, lo, t: tipoOSM(pl) });
    }
  });
  return out;
}

const TIPO_OSM = { city: 'city', town: 'town', village: 'village', hamlet: 'hamlet', isolated_dwelling: 'isolated_dwelling' };
export function tipoOSM(v) { return TIPO_OSM[v] || 'hamlet'; }

/**
 * Consulta OSM para pueblos y picos alrededor de un punto
 */
export function consultaOSM(la, lo) {
  const p = la.toFixed(3) + ',' + lo.toFixed(3);
  return '[out:csv(::lat,::lon,name,place,natural,ele;false;"|")][timeout:25];(node["place"~"^(city|town|village|hamlet|isolated_dwelling|locality)$"]["name"](around:15000,' + p + ');node["natural"="peak"]["name"](around:50000,' + p + '););out;';
}

/**
 * Parsea catálogo de picos (formato data/picos.js)
 */
export function parsePicos(t) {
  const out = [];
  t.split('\n').forEach(l => {
    const k = l.split('|');
    if (k.length < 4) return;
    const a = parseFloat(k[0]), b = parseFloat(k[1]);
    const e = parseFloat(String(k[k.length - 1]).replace(',', '.')), n = k.slice(2, -1).join('|').trim();
    if (isNaN(a) || isNaN(b) || isNaN(e) || !n) return;
    out.push([n, a, b, e]);
  });
  return out;
}

import { avisar } from './ui-helpers.js';

/**
 * Muestra mensaje en el toast de la cámara
 */
export function infoCam(txt, ms) {
  avisar(txt, ms);
}

/**
 * Normaliza nombre de pico para deduplicación
 */
export function nombrePico(n) {
  return n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(w => w && !/^(pico|cerro|monte|alto|el|la|los|las|de|del)$/.test(w)).join(' ');
}

/**
 * Quita picos duplicados (mismo nombre a <3km o cualquier pico a <300m)
 */
export function quitarDuplicados(lista) {
  const orden = lista.slice().sort((a, b) => ((b.mio ? 1 : 0) - (a.mio ? 1 : 0)) || (b.e - a.e)), ok = [];
  orden.forEach(q => {
    const nq = nombrePico(q.n);
    const dup = ok.some(o => {
      if (Math.abs(q.la - o.la) > 0.03 || Math.abs(q.lo - o.lo) > 0.06) return false;
      const d = dst(q.la, q.lo, o.la, o.lo);
      return d < 0.3 || (d < 3 && o._n === nq);
    });
    if (!dup) { q._n = nq; ok.push(q); }
  });
  return ok;
}

/**
 * Pide picos a Overpass
 */
export async function pedirPicos(q) {
  return pedirOverpass(q, parsePicos, 25000);
}