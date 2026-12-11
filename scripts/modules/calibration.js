/* ============================================================
   Calibración de brújula
   ============================================================ */

import { envolver, dst, brg, dif, fmtOff, R } from './geometry.js';
import { getHd, getPitF, sinBrujula, rumboConfiable, getHzOff, setHzOff, getHzPrev, setHzPrev, getHzDet, setHzDet } from './compass.js';

// Estado de calibración
export let off = 0;
export let tab = {};
let calVivoSnap = null;
let calVivoDelta = 0;
let calAnd = null, cal2 = { b: null, o: null }, calPend = null;

/**
 * Carga calibración guardada de localStorage
 */
export function cargarCalibracion() {
  try {
    const so = parseFloat(localStorage.getItem('off'));
    if (!isNaN(so)) off = so;
  } catch (e) {}
  try {
    const st0 = JSON.parse(localStorage.getItem('tab') || '{}');
    if (st0 && typeof st0 === 'object') tab = st0;
  } catch (e) {}
}

/**
 * Guarda calibración en localStorage
 */
export function guardarOff() {
  try {
    localStorage.setItem('off', String(off));
    localStorage.setItem('tab', JSON.stringify(tab));
  } catch (e) {}
}

/**
 * Añade una corrección direccional a la tabla
 */
export function ponerTab(h, o) {
  tab[Math.round(((h % 360) + 360) % 360 / 45) % 8] = { o: o, n: 1 };
}

/**
 * Calcula la corrección para un rumbo dado (mezcla global + direccional)
 */
export function offPara(h) {
  const ks = Object.keys(tab);
  if (!ks.length) return off;
  let sw = 0, so = 0, w;
  ks.forEach(k => {
    w = 1 / Math.pow(dif(h, k * 45) + 10, 2);
    sw += w; so += w * tab[k].o;
  });
  w = 1 / Math.pow(100, 2); sw += w; so += w * off;
  return so / sw;
}

/**
 * Máxima diferencia entre elementos de un array de ángulos
 */
export function maxDif(a) {
  let m = 0;
  for (let i = 1; i < a.length; i++) m = Math.max(m, dif(a[i], a[0]));
  return m;
}

/**
 * Reinicia el ajuste en vivo
 */
export function reiniciarVivo() {
  const cp = {};
  Object.keys(tab).forEach(k => { cp[k] = { o: tab[k].o, n: tab[k].n }; });
  calVivoSnap = { off: off, tab: cp, hzOff: 0 };
  calVivoDelta = 0;
}

/**
 * Aplica un delta al ajuste en vivo
 */
export function aplicarVivo(delta) {
  if (!calVivoSnap) reiniciarVivo();
  calVivoDelta = Math.max(-25, Math.min(25, Math.round(delta * 2) / 2));
  off = envolver(calVivoSnap.off - calVivoDelta);
  tab = {};
  Object.keys(calVivoSnap.tab).forEach(k => {
    tab[k] = { o: envolver(calVivoSnap.tab[k].o - calVivoDelta), n: calVivoSnap.tab[k].n };
  });
  // hzOff se resetea en el módulo principal
}

/**
 * Deshace el ajuste en vivo
 */
export function deshacerVivo() {
  if (!calVivoSnap) return;
  off = calVivoSnap.off;
  tab = {};
  Object.keys(calVivoSnap.tab).forEach(k => { tab[k] = { o: calVivoSnap.tab[k].o, n: calVivoSnap.tab[k].n }; });
  calVivoDelta = 0;
  calVivoSnap = null;
}

/**
 * Confirma el ajuste en vivo
 */
export function confirmarVivo() {
  calVivoSnap = null; calVivoDelta = 0;
  // hzOff se resetea en el módulo principal
  guardarOff();
}

/**
 * Calcula lista de pueblos para calibración (ordenados por cercanía a la mira)
 * Requiere: pos, P, declinacion()
 */
export function llenarCal(pos, P, declinacion) {
  if (!pos) return [];
  const hc = getHd() + declinacion();
  return P
    .filter(p => p[3] !== 'hamlet' && p[3] !== 'isolated_dwelling')
    .map(p => ({ n: p[0], la: p[1], lo: p[2], k: dst(pos.latitude, pos.longitude, p[1], p[2]) }))
    .filter(p => p.k > 0.5 && p.k < 25)
    .sort((a, b) => (
      Math.round(dif(brg(pos.latitude, pos.longitude, a.la, a.lo), hc) / 2) -
      Math.round(dif(brg(pos.latitude, pos.longitude, b.la, b.lo), hc) / 2)
    ) || (a.k - b.k))
    .slice(0, 120);
}

/**
 * Calibración con un lugar en la mira
 * @param {Object} t - pueblo seleccionado {n, la, lo}
 * @param {boolean} dosLugares - si true, usa método de dos puntos
 * @returns {Object|null} resultado {off, txt} o null si error
 */
export function calibrarConLugar(t, dosLugares, pos, hd, declinacion) {
  if (!t || !pos) return { error: 'No hay pueblo seleccionado o posición' };
  if (sinBrujula()) return { error: 'No llegan datos de la brújula' };

  const b = brg(pos.latitude, pos.longitude, t.la, t.lo);
  const o = envolver(b - hd - declinacion());

  if (!dosLugares) {
    if (Math.abs(o) > 18 && !(calPend && calPend.i === t && dif(calPend.o, o) < 5)) {
      calPend = { i: t, o: o };
      return { error: 'Esa corrección es muy grande (' + fmtOff(o) + '). Comprueba que el lugar es el correcto.' };
    }
    calPend = null;
    off = o; ponerTab(hd, o); cal2 = { b: null, o: null };
    return { off, txt: '✓ Calibrado (' + fmtOff(o) + ')' };
  }

  if (cal2.o === null) {
    cal2 = { b: b, o: o, h: hd };
    return { pending: 'Lugar 1 guardado. Elige OTRO lugar en una dirección distinta (al menos 30°) y pulsa de nuevo.' };
  }

  if (dif(b, cal2.b) < 30) {
    return { error: 'Ese lugar está casi en la misma dirección que el primero. Elige otro más hacia un lado.' };
  }

  const d2 = envolver(o - cal2.o);
  ponerTab(cal2.h, cal2.o); ponerTab(hd, o);
  off = envolver(cal2.o + d2 / 2);
  let txt = '✓ Calibrado con dos lugares (' + fmtOff(off) + ')';
  if (Math.abs(d2) > 10) txt += '. Aviso: los dos errores difieren ' + Math.round(Math.abs(d2)) + '°, la brújula no falla igual en todas las direcciones.';
  cal2 = { b: null, o: null };
  return { off, txt };
}

/**
 * Calibración andando (comparando brújula con GPS)
 * @param {Object} c - posición GPS actual
 */
export function calAndar(c, pos, hd, declinacion) {
  if (!calAnd) return;
  const dm = dst(calAnd.la, calAnd.lo, c.latitude, c.longitude) * 1000;
  if (Math.abs(getPitF()) < 30) calAnd.s.push(hd);
  const need = Math.max(30, 2.5 * (c.accuracy || 10));
  if (dm < need || calAnd.s.length < 2) {
    return { progress: Math.round(dm) + ' de ' + Math.round(need) + ' m' + (Math.abs(getPitF()) >= 30 ? ' Pon el móvil en vertical.' : '') };
  }

  let sx = 0, sy = 0, mal = 0;
  calAnd.s.forEach(a => { sx += Math.sin(a * R); sy += Math.cos(a * R); });
  const media = (Math.atan2(sx, sy) / R + 360) % 360;
  calAnd.s.forEach(a => { mal = Math.max(mal, dif(a, media)); });
  const b = brg(calAnd.la, calAnd.lo, c.latitude, c.longitude);
  calAnd = null;

  if (mal > 25) return { error: 'El móvil se movió demasiado (±' + Math.round(mal) + '°). Inténtalo de nuevo.' };

  off = envolver(b - media - declinacion()); ponerTab(media, off);
  return { off, txt: '✓ Calibrado andando (' + fmtOff(off) + ')' };
}

/**
 * Quita toda la calibración
 */
export function resetCalibracion() {
  off = 0; tab = {}; calAnd = null; cal2 = { b: null, o: null }; calPend = null; calVivoSnap = null; calVivoDelta = 0;
  guardarOff();
  return 'Calibración quitada';
}

/**
 * Cambia la vista del panel de calibración
 * @param {number} v - vista (0=cerrar, 1=lista, 2=dos lugares, 3=andando, 4=ajuste vivo, 5=FOV)
 */
export function calVista(v) {
  ['calmenu', 'calv1', 'calv2', 'calv3', 'calv4', 'calv5'].forEach((id, i) => {
    const el = document.getElementById(id);
    if (el) el.style.display = (i === v) ? 'block' : 'none';
  });
  if (v === 1) llenarCal();
  if (v === 5) {
    const fovr = document.getElementById('fovr');
    const fovv = document.getElementById('fovv');
    if (fovr) fovr.value = String(Math.round(getFOVL() * 10) / 10);
    if (fovv) fovv.textContent = fmtFov(getFOVL());
  }
  const cal = document.getElementById('cal');
  if (cal) cal.className = v === 0 ? 'menu' : '';
  ajustarMira();
  calAnd = null; cal2 = { b: null, o: null }; calPend = null;
  const calst = document.getElementById('calst');
  if (calst) calst.textContent = '';
  if (v === 3) actOcho();
}

function getFOVL() { return 69.4; }
function fmtFov(v) { return v.toFixed(1).replace('.', ',') + '°'; }
function ajustarMira() {}
function actOcho() {}
export { actOcho };

/**
 * Finaliza la calibración y guarda
 */
export function finCal(txt) {
  setHzOff(0); setHzPrev(null); setHzDet(null); calPend = null; guardarOff(); reiniciarVivo();
  const calst = document.getElementById('calst');
  if (calst) calst.textContent = txt + (Math.abs(off) > 18 ? ' Aviso: corrección grande; si el rumbo no cuadra, quita la calibración y repite apuntando a un pueblo conocido.' : '');
  // pintar() would be called externally
}

/**
 * Abre el panel de calibración
 */
export function abrirCalibracion() {
  calVista(1);
}

/**
 * Getters para estado
 */
export function getOff() { return off; }
export function setOff(v) { off = v; }
export function getTab() { return tab; }
export function setTab(v) { tab = v; }
export function getCalVivoDelta() { return calVivoDelta; }
export function setCalVivoDelta(v) { calVivoDelta = v; }
export function getCalVivoSnap() { return calVivoSnap; }
export function setCalVivoSnap(v) { calVivoSnap = v; }
export function getCalAnd() { return calAnd; }
export function setCalAnd(v) { calAnd = v; }
export function getCal2() { return cal2; }
export function setCal2(v) { cal2 = v; }
export function getCalPend() { return calPend; }
export function setCalPend(v) { calPend = v; }