/* ============================================================
   Etiquetas sobre la cámara: cálculo y dibujo
   ============================================================ */

import { CURVATURA, R, envolver, brg, dst, radPueblo, rotular, colorDe, fmtKm, DS, nJ, ek, puntoCardinal, fEff } from './geometry.js';
import { getHd, getPitF } from './compass.js';
import { offPara } from './calibration.js';
import { declinacion } from './declination.js';
import { panVis, elevC, pan } from './relief.js';
import { getAlcance, getVerPicos, getVerAldeas, getModoCoche, getStab, getStabEsc, getRumboC, getUsarRelieve } from './state.js';
import { PK, COL, COLPK, selVis, tapSel, tapPico, getZoom } from './state.js';
import { posEfectiva } from './navigation.js';
import { rumboC } from './navigation.js';

// Pool de elementos DOM reutilizables
const etqPool = { ln: [], pt: [], pk: [], et: [] };
let etqNivel = {};
let etqHit = [];
let legC = '';

/**
 * Calcula las etiquetas visibles y las prepara para dibujar
 */
export function etiquetas(pe, hdc, pm) {
  const W = innerWidth, H = innerHeight, f = fEff(getZoom(), getStabEsc()), med = Math.atan((W / 2) / f) / R + 3;
  const c = [], dLa = alcance / 110, dLo = alcance / (110 * Math.max(0.01, Math.cos(pe.latitude * R)));

  // Candidatos: pueblos o picos
  const cand = verPicos ? [] : enRecuadro(pe.latitude, pe.longitude, dLa, dLo);

  for (let i = 0; i < cand.length; i++) {
    const p = cand[i], t = p[3] || 'city', corto = t === 'hamlet' || t === 'isolated_dwelling';
    if (corto && !verAldeas) continue;
    if (Math.abs(p[1] - pe.latitude) > dLa || Math.abs(p[2] - pe.longitude) > dLo) continue;

    const d = envolver(brg(pe.latitude, pe.longitude, p[1], p[2]) - hdc);
    const dk = dst(pe.latitude, pe.longitude, p[1], p[2]);
    if (dk < 0.4 || dk > alcance || (corto && dk > 12)) continue;

    const rad = radPueblo(t, dk);
    if (Math.abs(d) - rad > med) continue;

    c.push({
      n: p[0], la: p[1], lo: p[2], t, dk, d, rad,
      sel: !!(selVis && selVis.n === p[0] && Math.abs(selVis.la - p[1]) < 1e-6 && Math.abs(selVis.lo - p[2]) < 1e-6),
      tap: !!(tapSel && tapSel.n === p[0] && Math.abs(tapSel.la - p[1]) < 1e-6 && Math.abs(tapSel.lo - p[2]) < 1e-6)
    });
  }

  // El pueblo señalado por la mira va primero
  c.sort((a, b) => ((b.sel || b.tap) ? 1 : 0) - ((a.sel || a.tap) ? 1 : 0) || a.dk - b.dk);

  etqHit = [];
  const out = [], used = [], fc = 0, fp = 0, fa = 0;

  // Obstáculos (panel superior, plegar, leyenda)
  const topMin = document.body.classList.contains('on') ?
    document.querySelector('main').getBoundingClientRect().bottom + 4 : 0;
  function obst(id) {
    const e = document.getElementById(id);
    if (!e) return;
    const s = getComputedStyle(e);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return;
    const r = e.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) used.push({ a: r.left - 3, b: r.right + 3, c: r.top - 3, d: r.bottom + 3 });
  }
  obst('plegar'); obst('leyenda');

  function hueco(x, w, yb, id) {
    const pref = (id != null && etqNivel[id] != null) ? etqNivel[id] : 0;
    const orden = [pref];
    for (let j = 0; j < 6; j++) if (j !== pref) orden.push(j);
    for (const L of orden) {
      const y2 = yb - L * 36;
      const r = { a: x - w / 2 - 3, b: x + w / 2 + 3, c: y2 - 34, d: y2 };
      if (r.c < topMin) continue;
      if (!used.some(o => r.a < o.b && r.b > o.a && r.c < o.d && r.d > o.c)) {
        used.push(r); if (id != null) etqNivel[id] = L; return L;
      }
    }
    return -1;
  }

  function elev(q, e, dk) {
    return (pan && typeof e === 'number') ? Math.atan2(e - pan.H0 - Math.pow(dk * 1000, 2) * CURVATURA, dk * 1000) : 0;
  }

  let n = 0;
  for (let i = 0; i < c.length && n < 14; i++) {
    const q = c[i];
    let v = (q.sel || q.tap) ? true : panVis(q);
    if (v === null || v === undefined) v = pan ? true : q.dk <= 10;
    if (v !== true) continue;

    const x = W / 2 + f * Math.tan(q.d * R);
    const ax = Math.max(4, Math.min(W - 4, x));
    const nom = rotular(q.n, (q.sel || q.tap) ? 26 : 20);
    const dtx = (q.dk < 10 ? q.dk.toFixed(1) : Math.round(q.dk)) + ' km';
    const w = Math.round(8.5 * nom.length + 6.5 * dtx.length + 34) * ((q.sel || q.tap) ? 1.2 : 1);
    const lx = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x));

    const e = elevC[ek(q)];
    const el = elev(q, e, q.dk);
    const y = H / 2 - f * Math.tan(el - pitF * R);
    const col = colorDe(q);

    const L = hueco(lx, w, y - 8, q.n + '|' + q.la + '|' + q.lo);
    if (L < 0) { if (!q.sel && !q.tap) continue; L = 0; }
    const ty = y - 8 - L * 36; n++;

    if (q.t === 'city') fc = 1; else if (q.t === 'hamlet' || q.t === 'isolated_dwelling') fa = 1; else fp = 1;

    out.push({ k: 'ln', x: Math.round(lx), y: Math.round(ty), h: Math.max(0, Math.round(y - ty)), dx: Math.round(ax - lx), c: col });
    out.push({ k: 'pt', x: Math.round(x), y: Math.round(y), c: col, sel: q.sel || q.tap });
    etqHit.push({ n: q.n, la: q.la, lo: q.lo, t: q.t, dk: q.dk, x: lx, y: y, ty, w });
    out.push({ k: 'et', x: Math.round(lx), y: Math.round(ty), c: col, sel: q.sel || q.tap, html: esc(nom) + '<small> ' + (q.dk < 10 ? q.dk.toFixed(1) : Math.round(q.dk)) + ' km</small>' });
  }

  // Picos
  if (verPicos && PK.length && pan) {
    const cp = [];
    for (let i = 0; i < PK.length; i++) {
      const k = PK[i];
      if (Math.abs(k.la - pe.latitude) > dLa || Math.abs(k.lo - pe.longitude) > dLo) continue;
      const dd = envolver(brg(pe.latitude, pe.longitude, k.la, k.lo) - hdc);
      if (Math.abs(dd) > med) continue;
      const dkk = dst(pe.latitude, pe.longitude, k.la, k.lo);
      if (dkk < 0.5 || dkk > alcance) continue;
      cp.push({ n: k.n, la: k.la, lo: k.lo, e: k.e, dk: dkk, d: dd });
    }
    cp.sort((a, b) => {
      const A = (pm && a.n === pm.n && Math.abs(a.la - pm.la) < 1e-6 && Math.abs(a.lo - pm.lo) < 1e-6) ||
        (tapPico && a.n === tapPico.n && Math.abs(a.la - tapPico.la) < 1e-6 && Math.abs(a.lo - tapPico.lo) < 1e-6);
      const B = (pm && b.n === pm.n && Math.abs(b.la - pm.la) < 1e-6 && Math.abs(b.lo - pm.lo) < 1e-6) ||
        (tapPico && b.n === tapPico.n && Math.abs(b.la - tapPico.la) < 1e-6 && Math.abs(b.lo - tapPico.lo) < 1e-6);
      return (B ? 1 : 0) - (A ? 1 : 0) || b.e - a.e;
    });

    let np = 0;
    for (let i = 0; i < cp.length && np < 12; i++) {
      const m = cp[i];
      const esSel = (pm && m.n === pm.n && Math.abs(m.la - pm.la) < 1e-6 && Math.abs(m.lo - pm.lo) < 1e-6) ||
        (tapPico && m.n === tapPico.n && Math.abs(m.la - tapPico.la) < 1e-6 && Math.abs(m.lo - tapPico.lo) < 1e-6);
      let vv = panVis(m); if (vv === null || vv === undefined) vv = pan ? true : m.dk <= 10;
      if (vv !== true) continue;

      const px = W / 2 + f * Math.tan(m.d * R);
      let py = H / 2 - f * Math.tan(elev(m, m.e, m.dk) - pitF * R);
      if (py < topMin + 14 || py > H - 100) {
        if (!esSel) continue;
        py = Math.max(topMin + 22, Math.min(H - 96, py));
      }
      const txt = '▲ ' + rotular(m.n, esSel ? 26 : 20);
      const sub = ' ' + Math.round(m.e).toLocaleString('es-ES') + ' m · ' + (m.dk < 10 ? m.dk.toFixed(1) : Math.round(m.dk)) + ' km';
      const pw = Math.round(8 * (txt.length + sub.length) * 0.95 + 24);
      const lpx = Math.max(pw / 2 + 6, Math.min(W - pw / 2 - 6, px));
      const PL = hueco(lpx, pw, py - 10, m.n + '|' + m.la + '|' + m.lo);
      if (PL < 0) { if (!esSel) continue; PL = 0; }
      const pty = py - 10 - PL * 36; np++;

      out.push({ k: 'ln', x: Math.round(lpx), y: Math.round(pty), h: Math.max(0, Math.round(py - pty)), dx: Math.round(px - lpx), c: COLPK });
      out.push({ k: 'pk', x: Math.round(px), y: Math.round(py), sel: esSel });
      etqHit.push({ n: m.n, la: m.la, lo: m.lo, e: m.e, dk: m.dk, x: lpx, y: py, ty: pty, w: pw, pico: true, sel: esSel });
      out.push({ k: 'et', x: Math.round(lpx), y: Math.round(pty), c: COLPK, sel: esSel, pico: true, html: esc(txt) + '<small>' + esc(sub) + '</small>' });
    }
  }

  // Actualiza leyenda
  const key = (fc ? 1 : 0) + '' + (fp ? 1 : 0) + (fa ? 1 : 0) + (np ? 1 : 0);
  if (key !== legC) {
    legC = key;
    document.getElementById('lgC').className = fc ? 'v' : '';
    document.getElementById('lgP').className = fp ? 'v' : '';
    document.getElementById('lgA').className = fa ? 'v' : '';
    document.getElementById('lgK').className = np ? 'v' : '';
    document.getElementById('leyenda').className = (fc || fp || fa || np) ? '' : 'vacia';
  }

  pintarEtq(out);
}

/**
 * Dibuja las etiquetas usando el pool de elementos reutilizables
 */
export function pintarEtq(out) {
  const cont = document.getElementById('etq');
  const n = { ln: 0, pt: 0, pk: 0, et: 0 };
  for (let i = 0; i < out.length; i++) {
    const o = out[i];
    const pool = etqPool[o.k];
    let el = pool[n[o.k]];
    if (!el) { el = document.createElement(o.k === 'et' ? 'div' : 'i'); el.className = o.k; el._cl = o.k; cont.appendChild(el); pool.push(el); }
    n[o.k]++;
    if (el._oc) { el.style.display = ''; el._oc = false; }
    const v = o.k + (o.sel ? ' sel' : '') + (o.pico ? ' pico' : '');
    if (el._cl !== v) { el.className = v; el._cl = v; }
    const rot = (o.k === 'ln' && o.dx) ? ' rotate(' + (Math.round(Math.atan2(-o.dx, o.h) * 1800 / Math.PI) / 10) + 'deg)' : '';
    const t = 'translate(' + o.x + 'px,' + o.y + 'px)' + rot + (o.k === 'et' ? ' translate(-50%,-100%)' : '');
    if (el._tr !== t) { el.style.transform = t; el._tr = t; }
    if (o.k === 'ln') {
      const hl = o.dx ? Math.round(Math.sqrt(o.h * o.h + o.dx * o.dx)) : o.h;
      if (el._h !== hl) { el.style.height = hl + 'px'; el._h = hl; }
      if (el._co !== o.c) { el.style.background = o.c; el._co = o.c; }
    } else if (o.k === 'pt') {
      if (el._co !== o.c) { el.style.background = o.c; el._co = o.c; }
    } else if (o.k === 'et') {
      const v2 = o.c + '|' + (o.sel ? 1 : 0);
      if (el._co !== v2) { el.style.borderColor = o.c; el.style.background = o.sel ? o.c : ''; el._co = v2; }
      if (el._html !== o.html) { el.innerHTML = o.html; el._html = o.html; }
    }
  }
  ocultarSobrantes(n);
}

function ocultarSobrantes(n) {
  for (const k in etqPool) {
    const pool = etqPool[k];
    const used = n ? n[k] : 0;
    for (let i = used; i < pool.length; i++) {
      if (!pool[i]._oc) { pool[i].style.display = 'none'; pool[i]._oc = true; }
    }
  }
}

export function limpiarEtq() {
  etqHit = []; etqNivel = {}; ocultarSobrantes(null);
  document.getElementById('lgC').className = '';
  document.getElementById('lgP').className = '';
  document.getElementById('lgA').className = '';
  document.getElementById('lgK').className = '';
  document.getElementById('leyenda').className = 'vacia';
}

export function getEtqHit() { return etqHit; }