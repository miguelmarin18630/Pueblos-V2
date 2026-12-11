/* ============================================================
   Brújula: filtro One-Euro, cabeceo, orientación
   ============================================================ */

import { envolver, R, dif } from './geometry.js';
import { offPara } from './calibration.js';
import { declinacion } from './declination.js';

// Constantes del filtro One-Euro (medidas en tests/rumbo.js)
export const OEF_MIN = 1.5;
export const OEF_BETA = 0.10;
export const OEF_DCUT = 1.0;
export const OEF_SALTO = 15;
export const OEF_CONF = 8;
export const OEF_HUECO = 0.3;

// Estado del filtro de rumbo
let sm = null, smRaw = null, smDx = 0, smT = 0, smPend = null, hdRaw = null;
export let hd = 0;
let tp = 0;

// Estado del filtro de cabeceo
export let pit = 0, pitF = 0, pitV = 0, pitT = 0;

// Estado de orientación
export let oriAbs = false, oriN = 0, oriNorte = false, oriT0 = 0;
export let oriUltima = 0, oriVence = 0;
export let prec = null;

/**
 * Obtiene el rumbo filtrado actual
 */
export function getHd() { return hd; }

/**
 * Obtiene el cabeceo filtrado actual
 */
export function getPitF() { return pitF; }

/**
 * Obtiene el rumbo bruto (sin filtrar)
 */
export function getHdRaw() { return hdRaw; }

/**
 * Establece el rumbo (entrada del sensor, aplica filtro One-Euro)
 * @param {number} n - rumbo en grados (0-360)
 */
export function setH(n) {
  n = ((n % 360) + 360) % 360;
  hdRaw = n;
  const t = Date.now();

  if (sm === null || smRaw === null) {
    sm = n; smRaw = n; smDx = 0; smT = t; smPend = null; hd = n;
  } else {
    let dt = (t - smT) / 1000; smT = t;
    if (dt > OEF_HUECO) {
      sm = n; smRaw = n; smDx = 0; smPend = null; hd = sm;
    } else {
      dt = Math.max(1 / 240, dt);
      let d = ((n - sm + 540) % 360) - 180;
      if (Math.abs(d) > OEF_SALTO) {
        if (smPend === null || Math.abs(((n - smPend + 540) % 360) - 180) >= OEF_CONF) {
          smPend = n;
        } else {
          sm = n; smRaw = n; smDx = 0; smPend = null; hd = sm;
        }
      } else {
        smPend = null;
        const dRaw = ((n - smRaw + 540) % 360) - 180; smRaw = n;
        const aD = 1 / (1 + 1 / (2 * Math.PI * OEF_DCUT * dt));
        smDx = aD * (dRaw / dt) + (1 - aD) * smDx;
        const cut = OEF_MIN + OEF_BETA * Math.abs(smDx);
        const a = 1 / (1 + 1 / (2 * Math.PI * cut * dt));
        sm = (sm + a * d + 360) % 360; hd = sm;
      }
    }
  }
  if (t - tp > 100) { tp = t; }
}

/**
 * Establece el cabeceo (entrada del sensor, aplica filtro One-Euro)
 * @param {number} v - cabeceo en grados (-90 a 90)
 */
export function setPit(v) {
  v = Math.max(-90, Math.min(90, v));
  const t = Date.now();
  if (!pitT) { pit = v; pitF = v; pitV = 0; pitT = t; return }
  let dt = (t - pitT) / 1000; pitT = t;
  if (dt > OEF_HUECO) { pit = v; pitF = v; pitV = 0; return }
  dt = Math.max(1 / 240, dt);
  const dRaw = v - pit;
  pitV = 0.8 * pitV + 0.2 * (dRaw / dt);
  const cut = OEF_MIN + OEF_BETA * Math.abs(pitV);
  const a = 1 / (1 + 1 / (2 * Math.PI * cut * dt));
  pitF += a * (v - pitF);
  pit = v;
}

/**
 * Manejador de eventos de orientación del dispositivo
 */
export function onOri(e) {
  const hayDatos = Number.isFinite(e.webkitCompassHeading) ||
    (Number.isFinite(e.alpha) && Number.isFinite(e.beta) && Number.isFinite(e.gamma));
  if (!hayDatos) return;

  oriN++;
  const abs = e.type === 'deviceorientationabsolute' || e.absolute === true;
  if (Number.isFinite(e.webkitCompassHeading) || abs) {
    if (!oriNorte) { sm = null; smRaw = null; smPend = null; }
    oriNorte = true;
    oriUltima = Date.now();
    clearTimeout(oriVence);
    oriVence = setTimeout(() => {}, 8050); // placeholder, real pintar() called externally
  }
  if (typeof e.beta === 'number') setPit(e.beta - 90);
  if (typeof e.webkitCompassAccuracy === 'number') prec = e.webkitCompassAccuracy;
  if (Number.isFinite(e.webkitCompassHeading)) { setH(e.webkitCompassHeading); return }
  if (abs) oriAbs = true;
  else if (oriAbs) return;

  const a = e.alpha * R, b = e.beta * R, g = e.gamma * R;
  const rA = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
  const rB = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  setH((Math.atan2(rA, rB) / R + 360) % 360);
}

/**
 * Indica si hay brújula disponible
 */
export function sinBrujula() { return oriN === 0; }

/**
 * Indica si el rumbo es fiable
 */
export function rumboConfiable() {
  return oriNorte && oriUltima > 0 && Date.now() - oriUltima < 8000 &&
    (prec === null || (prec >= 0 && prec <= 25));
}

// Estado de corrección por horizonte
export let hzAuto = true, hzSil = false, hzOff = 0, hzH = 0, hzT = 0, hzConf = 0, hzPrev = null, hzDet = null;

/**
 * Corrección por horizonte para un rumbo dado
 * @param {number} h - rumbo en grados
 * @returns {number} corrección en grados
 */
export function hzPara(h) {
  if (!hzAuto || !hzOff) return 0;
  const d = dif(h, hzH);
  return d <= 30 ? hzOff : d >= 90 ? 0 : hzOff * (90 - d) / 60;
}

/**
 * Getters para estado de horizonte
 */
export function getHzOff() { return hzOff; }
export function setHzOff(v) { hzOff = v; }
export function getHzH() { return hzH; }
export function setHzH(v) { hzH = v; }
export function getHzConf() { return hzConf; }
export function setHzConf(v) { hzConf = v; }
export function getHzAuto() { return hzAuto; }
export function setHzAuto(v) { hzAuto = v; }
export function getHzPrev() { return hzPrev; }
export function setHzPrev(v) { hzPrev = v; }
export function getHzDet() { return hzDet; }
export function setHzDet(v) { hzDet = v; }

/**
 * Reinicia los filtros (para calibración)
 */
export function reiniciarFiltros() {
  sm = smRaw = smPend = null; smDx = 0;
  pitF = 0; pitV = 0; pitT = 0;
  hzOff = 0; hzPrev = null; hzDet = null;
}