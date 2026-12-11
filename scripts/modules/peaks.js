/* ============================================================
   Picos de montaña: carga, deduplicación, mira
   ============================================================ */

import { R, envolver, brg, dst, rotular, fmtKm, DS, nJ, fEff } from './geometry.js';
import { panVis, elevC, pan, DEMLOC, ek, elevLocal } from './relief.js';
import { getUsarRelieve } from './state.js';
import { getAlcance, getPos, getPKALL, getVerAldeas, setVerAldeas, setPkProx, getPkProx, getPkCargando, getPkCentro, getPK, setPK, setPkCentro, setPkEstado, setPkCargando } from './state.js';
import { getHd, getPitF } from './compass.js';
import { normNombre } from './places.js';
import { verPicos, verAldeas, modoCoche, pkSel, pkSelT, setPkSel, setPkSelT, PK, COLPK, pkCentro, pkEstado, pkProx, pkCargando, PKALL, getZoom, getStabEsc } from './state.js';
import { parsePicos, quitarDuplicados, infoCam, pedirPicos, pedirOverpass, OVERPASS_SV, nombrePico } from './network.js';
import { cargarPicosBase, basePicosTodos, picosCerca } from './data.js';
import { bdGet, bdSet } from './storage.js';
import { misPicos } from './places.js';
import { avisar } from './ui-helpers.js';
import { pintar } from './ui.js';

/**
 * Usa picos cargados (actualiza PK, elevC, pkCentro, pkEstado)
 */
function usarPicos(c, aviso) {
  const mios = misPicos().map(d => ({ n: d[0], la: d[1], lo: d[2], e: d[3], mio: 1 }));
  setPK(quitarDuplicados(c.datos.map(d => ({ n: d[0], la: d[1], lo: d[2], e: d[3] })).concat(mios)));
  getPK().forEach(q => { elevC[ek(q)] = q.e; });
  setPkCentro({ la: c.la, lo: c.lo });
  setPkEstado('ok');
  infoCam('⛰ ' + getPK().length + ' picos cargados' + (aviso || ''));
  pintar();
}

/**
 * Fija estado de picos (coordina con filtros de pueblo)
 */
export function fijarPicos(on) {
  on = !!on;
  if (verPicos === on) return;
  setVerPicos(on);
  document.getElementById('picosb').classList.toggle('act', on);
  document.getElementById('picosb').setAttribute('aria-pressed', on ? 'true' : 'false');
  document.body.classList.toggle('picos', on);
  if (on) { setPkProx(0); cargarPicos(); }
  actAldeasBtn();
}

/**
 * Carga picos de la zona
 */
export async function cargarPicos() {
  if (getPkCargando() || !getPos() || Date.now() < getPkProx()) return;
  const la = getPos().latitude, lo = getPos().longitude;
  if (getPkCentro() && getPK().length && dst(la, lo, getPkCentro().la, getPkCentro().lo) < 20) return;
  setPkCargando(true); setPkEstado('cargando'); infoCam('Buscando picos de la zona…');

  if (!getPKALL() && !window.DATOS_PICOS) await cargarPicosBase();
  const locales = picosCerca(la, lo, 80);
  const hayMios = misPicos().some(d => dst(la, lo, d[1], d[2]) <= 80);
  if (locales.length || hayMios) { usarPicos({ la, lo, datos: locales }); setPkCargando(false); return; }

  let c = null;
  try { c = await bdGet('picos'); } catch (e) {}
  if (c && c.datos && c.datos.length && dst(la, lo, c.la, c.lo) < 20) { usarPicos(c); setPkCargando(false); return; }

  const q = '[out:csv(::lat,::lon,name,ele;false;"|")][timeout:18];node["natural"="peak"]["name"]["ele"](around:80000,' + la.toFixed(4) + ',' + lo.toFixed(4) + ');out;';
  let datos = null, motivosPk = [];
  try { datos = await pedirPicos(q); } catch (m) { motivosPk = m || []; }

  if (datos && datos.length) {
    c = { la, lo, datos, fecha: new Date().toLocaleDateString('es-ES') };
    try { await bdSet('picos', c); } catch (e) {}
    usarPicos(c);
  } else if (c && c.datos && c.datos.length && dst(la, lo, c.la, c.lo) < 60) {
    usarPicos(c, ' (guardados, sin conexión)');
  } else if (datos) {
    setPK([]); setPkCentro(null); setPkEstado('sin datos'); setPkProx(Date.now() + 60000);
    infoCam('OpenStreetMap no devolvió cumbres en esta zona.');
  } else {
    setPkEstado('error'); setPkProx(Date.now() + 20000);
    infoCam('No pude descargar los picos (' + (motivosPk.slice(0, 2).join('; ') || 'sin respuesta') + '). Reintentando…');
  }
  setPkCargando(false);
}

/**
 * Pico bajo la mira
 */
export function picoMira(pe, hdc) {
  const z = (typeof getZoom() === 'number' && getZoom() > 1) ? getZoom() : 1;
  let best = null, bs = 1e9, prev = null, prevSc = 1e9;
  const tol = Math.max(0.65, 3 / z);
  const f = fEff(getZoom(), getStabEsc()), vMax = Math.atan(innerHeight * 0.5 / f) / R + 3;
  const h0 = pan ? pan.H0 : (getPos() && typeof getPos().altitude === 'number' && isFinite(getPos().altitude) ? getPos().altitude + 2 : null);

  for (let i = 0; i < PK.length; i++) {
    const k = PK[i];
    if (Math.abs(k.la - pe.latitude) > alcance / 110 || Math.abs(k.lo - pe.longitude) > alcance / (110 * Math.max(0.01, Math.cos(pe.latitude * R)))) continue;
    const dd = Math.abs(envolver(brg(pe.latitude, pe.longitude, k.la, k.lo) - hdc));
    if (dd > tol) continue;
    const dk = dst(pe.latitude, pe.longitude, k.la, k.lo);
    if (dk < 0.5 || dk > alcance) continue;
    let vv = panVis(k); if (vv === null || vv === undefined) vv = pan ? true : dk <= 10;
    if (vv !== true) continue;
    let dv = 0;
    if (h0 !== null) {
      const el = Math.atan2(k.e - h0 - Math.pow(dk * 1000, 2) * CURVATURA, dk * 1000) / R;
      dv = Math.abs(el - getPitF());
      if (dv > vMax) continue;
    }
    const sc = Math.sqrt(dd * dd + 0.6 * dv * dv) - k.e / 10000;
    if (pkSel && k.n === pkSel.n && Math.abs(k.la - pkSel.la) < 1e-6 && Math.abs(k.lo - pkSel.lo) < 1e-6) { prev = { n: k.n, la: k.la, lo: k.lo, e: k.e, dk }; prevSc = sc; }
    if (sc < bs) { bs = sc; best = { n: k.n, la: k.la, lo: k.lo, e: k.e, dk }; }
  }
  if (best && prev && prev.n !== best.n && prevSc <= bs + 0.8 && Date.now() - pkSelT < 2500) { best = prev; bs = prevSc; }
  if (best && (!pkSel || pkSel.n !== best.n || Math.abs(pkSel.la - best.la) > 1e-6 || Math.abs(pkSel.lo - best.lo) > 1e-6)) { setPkSel({ n: best.n, la: best.la, lo: best.lo, e: best.e }); setPkSelT(Date.now()); }
  return best;
}

/**
 * Actualiza botones de aldeas/picos
 */
export function actAldeasBtn() {
  const s = document.getElementById('soloPueblos'), c = document.getElementById('conAldeas');
  if (!s || !c) return;
  s.disabled = false; c.disabled = false;
  s.style.opacity = ''; c.style.opacity = '';
  s.setAttribute('aria-pressed', (!getVerAldeas() && !verPicos) ? 'true' : 'false');
  c.setAttribute('aria-pressed', (getVerAldeas() && !verPicos) ? 'true' : 'false');
  s.title = 'Se ven solo pueblos (sin aldeas ni caseríos)';
  c.title = 'Se ven pueblos, aldeas y caseríos';
  s.setAttribute('aria-label', 'Solo pueblos: ' + s.title);
  c.setAttribute('aria-label', 'Con aldeas: ' + c.title);
}

/**
 * Ajusta filtros según tipo de lugar seleccionado en búsqueda
 */
export function filtroSegunTipo(t) {
  const aldea = t === 'hamlet' || t === 'isolated_dwelling';
  fijarPicos(t === 'pico');
  setVerAldeas(aldea);
  actAldeasBtn();
}

// Re-export para compatibilidad
export { PK, PKALL, pkCentro, pkEstado, pkProx, pkCargando, pkSel, pkSelT, verPicos };