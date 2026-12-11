/* ============================================================
   Declinación magnética: modelo WMM2025 (NOAA)
   Válido 2025-2030. En España: +0.4° a +1.1°
   ============================================================ */

// Coeficientes del modelo principal y variación anual (nT, nT/año)
export const WMM_G = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [-29351.8,-1410.8,0,0,0,0,0,0,0,0,0,0,0],
  [-2556.6,2951.1,1649.3,0,0,0,0,0,0,0,0,0,0],
  [1361.0,-2404.1,1243.8,453.6,0,0,0,0,0,0,0,0,0],
  [895.0,799.5,55.7,-281.1,12.1,0,0,0,0,0,0,0,0],
  [-233.2,368.9,187.2,-138.7,-142.0,20.9,0,0,0,0,0,0,0],
  [64.4,63.8,76.9,-115.7,-40.9,14.9,-60.7,0,0,0,0,0,0],
  [79.5,-77.0,-8.8,59.3,15.8,2.5,-11.1,14.2,0,0,0,0,0],
  [23.2,10.8,-17.5,2.0,-21.7,16.9,15.0,-16.8,0.9,0,0,0,0],
  [4.6,7.8,3.0,-0.2,-2.5,-13.1,2.4,8.6,-8.7,-12.9,0,0,0],
  [-1.3,-6.4,0.2,2.0,-1.0,-0.6,-0.9,1.5,0.9,-2.7,-3.9,0,0],
  [2.9,-1.5,-2.5,2.4,-0.6,-0.1,-0.6,-0.1,1.1,-1.0,-0.2,2.6,0],
  [-2.0,-0.2,0.3,1.2,-1.3,0.6,0.6,0.5,-0.1,-0.4,-0.2,-1.3,-0.7]
];

export const WMM_H = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,4545.4,0,0,0,0,0,0,0,0,0,0,0],
  [0,-3133.6,-815.1,0,0,0,0,0,0,0,0,0,0],
  [0,-56.6,237.5,-549.5,0,0,0,0,0,0,0,0,0],
  [0,278.6,-133.9,212.0,-375.6,0,0,0,0,0,0,0,0],
  [0,45.4,220.2,-122.9,43.0,106.1,0,0,0,0,0,0,0],
  [0,-18.4,16.8,48.8,-59.8,10.9,72.7,0,0,0,0,0,0],
  [0,-48.9,-14.4,-1.0,23.4,-7.4,-25.1,-2.3,0,0,0,0,0],
  [0,7.1,-12.6,11.4,-9.7,12.7,0.7,-5.2,3.9,0,0,0,0],
  [0,-24.8,12.2,8.3,-3.3,-5.2,7.2,-0.6,0.8,10.0,0,0,0],
  [0,3.3,0.0,2.4,5.3,-9.1,0.4,-4.2,-3.8,0.9,-9.1,0,0],
  [0,0,2.9,-0.6,0.2,0.5,-0.3,-1.2,-1.7,-2.9,-1.8,-2.3,0],
  [0,-1.3,0.7,1.0,-1.4,0.0,0.6,-0.1,0.8,0.1,-1.0,0.1,0.2]
];

export const WMM_DG = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [12.0,9.7,0,0,0,0,0,0,0,0,0,0,0],
  [-11.6,-5.2,-8.0,0,0,0,0,0,0,0,0,0,0],
  [-1.3,-4.2,0.4,-15.6,0,0,0,0,0,0,0,0,0],
  [-1.6,-2.4,-6.0,5.6,-7.0,0,0,0,0,0,0,0,0],
  [0.6,1.4,0.0,0.6,2.2,0.9,0,0,0,0,0,0,0],
  [-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9,0,0,0,0,0,0],
  [-0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8,0,0,0,0,0],
  [-0.1,0.2,0.0,0.5,-0.1,0.3,0.2,-0,0.2,0,0,0,0],
  [-0,-0.1,0.1,0.3,-0.3,0,0.3,-0.1,0.1,-0.1,0,0,0],
  [0.1,0.0,0.1,0.1,-0,-0.3,0,-0.1,-0.1,-0,-0,0,0],
  [0,-0,0,0,0,-0.1,0,-0,-0.1,-0.1,-0.1,-0.1,0],
  [0,0,-0,-0,-0,-0,0.1,-0,0,0,-0.1,-0,-0.1]
];

export const WMM_DH = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,-21.5,0,0,0,0,0,0,0,0,0,0,0],
  [0,-27.7,-12.1,0,0,0,0,0,0,0,0,0,0],
  [0,4.0,-0.3,-4.1,0,0,0,0,0,0,0,0,0],
  [0,-1.1,4.1,1.6,-4.4,0,0,0,0,0,0,0,0],
  [0,-0.5,2.2,0.4,1.7,1.9,0,0,0,0,0,0,0],
  [0,0.3,-1.6,-0.4,0.9,0.7,0.9,0,0,0,0,0,0],
  [0,0.6,0.5,-0.8,0.0,-1.0,0.6,-0.2,0,0,0,0,0],
  [0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2,0,0,0,0],
  [0,-0.3,0.3,-0.3,0.3,0.2,-0.1,-0.2,0.4,0.1,0,0,0],
  [0,0,-0,-0.2,0.1,-0.1,0.1,0.0,-0.1,0.2,-0,0,0],
  [0,-0,0.1,-0,0.1,-0,-0,0.1,-0,0,0,0,0],
  [0,-0,0,-0.1,0.1,-0,-0,-0,0,-0,-0,0,-0.1]
];

// Tablas de Legendre precalculadas
const wmmP = [], wmmDP = [], wmmRoot = [], wmmRoots = [];
(function () {
  for (let n = 0; n <= 12; n++) { wmmP.push(new Array(13).fill(0)); wmmDP.push(new Array(13).fill(0)); wmmRoot.push(0); wmmRoots.push([]); }
  for (let n = 2; n <= 12; n++) wmmRoot[n] = Math.sqrt((2 * n - 1) / (2 * n));
  for (let m = 0; m <= 12; m++) { const mm = m * m; for (let n = Math.max(m + 1, 2); n <= 12; n++) wmmRoots[m][n] = [Math.sqrt((n - 1) * (n - 1) - mm), 1 / Math.sqrt(n * n - mm)]; }
})();

const MAX = 12;
const RAD = Math.PI / 180;

/**
 * Calcula declinación magnética en grados (positiva al este)
 * @param {number} la - latitud
 * @param {number} lo - longitud
 * @param {number} hkm - altura en km
 * @param {number} anio - año decimal (ej. 2026.5)
 * @returns {number} declinación en grados
 */
export function wmmDecl(la, lo, hkm, anio) {
  const yf = Math.max(0, Math.min(5, anio - 2025));
  const lat = la * RAD, lon = lo * RAD, sl = Math.sin(lat), cl = Math.cos(lat);

  const a = 6378.137, b = 6356.7523142, r0 = 6371.2;
  const sr = Math.sqrt(a * a * cl * cl + b * b * sl * sl);
  const th = Math.atan2(cl * (hkm * sr + a * a), sl * (hkm * sr + b * b));
  const r = Math.sqrt(hkm * hkm + 2 * hkm * sr + (a * a * a * a - (a * a * a * a - b * b * b * b) * sl * sl) / (a * a - (a * a - b * b) * sl * sl));
  const c = Math.cos(th), s = Math.sin(th), invS = 1 / (s || 1e-8);

  const P = wmmP, DP = wmmDP;
  P[0][0] = 1; P[1][1] = s; DP[0][0] = 0; DP[1][1] = c; P[1][0] = c; DP[1][0] = -s;

  for (let n = 2; n <= MAX; n++) {
    P[n][n] = P[n - 1][n - 1] * s * wmmRoot[n];
    DP[n][n] = (DP[n - 1][n - 1] * s + P[n - 1][n - 1] * c) * wmmRoot[n];
  }
  for (let m = 0; m <= MAX; m++) for (let n = Math.max(m + 1, 2); n <= MAX; n++) {
    const q = wmmRoots[m][n];
    P[n][m] = (P[n - 1][m] * c * (2 * n - 1) - P[n - 2][m] * q[0]) * q[1];
    DP[n][m] = ((DP[n - 1][m] * c - P[n - 1][m] * s) * (2 * n - 1) - DP[n - 2][m] * q[0]) * q[1];
  }

  const sm = [], cm = [];
  for (let m = 0; m <= MAX; m++) { sm[m] = Math.sin(m * lon); cm[m] = Math.cos(m * lon); }

  let BR = 0, BTH = 0, BPHI = 0, fn0 = r0 / r, fn = fn0 * fn0;
  for (let n = 1; n <= MAX; n++) {
    let c1 = 0, c2 = 0, c3 = 0;
    for (let m = 0; m <= n; m++) {
      const g = WMM_G[n][m] + yf * WMM_DG[n][m];
      const h = WMM_H[n][m] + yf * WMM_DH[n][m];
      const tmp = g * cm[m] + h * sm[m];
      c1 += tmp * P[n][m];
      c2 += tmp * DP[n][m];
      c3 += m * (g * sm[m] - h * cm[m]) * P[n][m];
    }
    fn *= fn0;
    BR += (n + 1) * c1 * fn;
    BTH -= c2 * fn;
    BPHI += c3 * fn * invS;
  }
  const psi = th - (Math.PI / 2 - lat);
  const x = -BTH * Math.cos(psi) - BR * Math.sin(psi);
  const y = BPHI;
  return Math.atan2(y, x) / RAD;
}

// Estado de caché
let declV = 0, declLa = 999, declLo = 999, declAl = 999, declT = 0;

/**
 * Declinación en la posición actual (se recalcula cada hora o al cambiar zona)
 * @returns {number} declinación en grados
 */
export function declinacion() {
  if (!getPos()) return 0;
  const pos = getPos();
  const ahora = Date.now();
  const la = Math.round(pos.latitude * 100) / 100;
  const lo = Math.round(pos.longitude * 100) / 100;
  const al = Math.round((pos.altitude || 0) / 10) * 10;
  if (ahora - declT < 3600000 && la === declLa && lo === declLo && al === declAl) return declV;
  declLa = la; declLo = lo; declAl = al; declT = ahora;
  const d = new Date(), y = d.getUTCFullYear();
  const anio = y + (Date.UTC(y, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(y, 0, 1)) / 86400000 / 365.25;
  declV = Math.round(wmmDecl(la, lo, al / 1000, anio) * 10) / 10;
  return declV;
}

/**
 * Migra calibraciones antiguas (descuenta declinación una vez)
 */
export function migrarDecl() {
  try {
    if (localStorage.getItem('decl2025')) return;
    if (!getPos()) return;
    const d = declinacion();
    if (getOff() || Object.keys(getTab()).length) {
      setOff(envolver(getOff() - d));
      const tab = getTab();
      Object.keys(tab).forEach(k => { tab[k].o = envolver(tab[k].o - d); });
      setTab(tab);
      guardarOff();
    }
    localStorage.setItem('decl2025', '1');
  } catch (e) {}
}

function getPos() { return null; }
function getOff() { return 0; }
function setOff(v) { }
function getTab() { return {}; }
function setTab(v) { }
function guardarOff() { }
function envolver(x) { return ((x % 360) + 540) % 360 - 180; }