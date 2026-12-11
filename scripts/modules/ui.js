/* ============================================================
   UI: repintado, estado, modales, avisos, captura
   ============================================================ */

import { getPos, getVerPicos, getAlcance, getUsarRelieve, getZoom, getPan, getSelVis, setSelVis, getTapSel, getEtqHit, getPK, getVerAldeas, getModoCoche, getHd, getPitF, getOff, getTab, getPosElegida, getPosAprox, getPosFuente, getPosFecha, getPrec, getOcho8, getHdRaw, getInvActivo, getInvDest, getStream, getPista, getCamErr, getCamBusy, getCamSes, getPanGen, getPanEnCurso, getPanBloq, getFuenteRel, getErrRel, getBloqRel, getOmLibres, getOMCupo, getReservaElev, getVisCache, getVisUso, getCacheV, getEnCurso, getSinRelK, getUltimoPintado, setUltimoPintado } from './state.js';
import { envolver, dif, fmtOff, fmtDec, colorDe, fmtKm, rotular, puntoCardinal, esc, R, CURVATURA, brg, dst, radPueblo } from './geometry.js';
import { rumboConfiable, setH, setPit, onOri, sinBrujula } from './compass.js';
import { panVis, construirPano, reintentarPano, vaciarElev, elevC, pan, DEMLOC, panGen, panEnCurso, panBloq, fuenteRel, errRel, bloqRel, omUso } from './relief.js';
import { RESERVA_ELEV } from './state.js';
import { etiquetas, limpiarEtq, pintarEtq } from './labels.js';
import { picoMira, cargarPicos, PK, verPicos, pkEstado, pkProx, pkCentro, pkSel, pkSelT, fijarPicos, actAldeasBtn } from './peaks.js';
import { mostrarInvFlecha } from './ui-helpers.js';
import { activarInv, desactivarInv, pintarInv, rumboC, posEfectiva, actualizarMarcha } from './navigation.js';
import { getHdH, getRumboGPS, getVelAlta, getVelBaja, getVelGPS } from './state.js';
import { pantallaEncendida } from './camera.js';
import { avisar, mostrarGuia, consejosPrimeraVez, a2hsTrasIdentificar, $, textoSiCambio, ajustarMira, cerrarMas, cerrarOcho } from './ui-helpers.js';
import { actOcho, finCal, abrirCalibracion, calVista, reiniciarVivo, aplicarVivo, deshacerVivo, confirmarVivo, llenarCal, calibrarConLugar, calAndar, calAndar as calAndarCal, resetCalibracion, setOff, setTab, offPara } from './calibration.js';
import { declinacion, migrarDecl } from './declination.js';

// Dirty flags para repintado eficiente
let ultimoPintado = {
  lat: 0, lon: 0, alt: 0,
  hd: 0, pitF: 0,
  zoom: 1, alcance: 40,
  verPicos: false, verAldeas: false, usarRelieve: true,
  off: 0, tabK: '', hzOff: 0, hzH: 0
};

let rafP = 0;
let estC = '';
let cintaC = '';

// Umbrales para considerar cambio significativo
const UMBRAL_HD = 0.15, UMBRAL_PIT = 0.1, UMBRAL_ALT = 5;

/**
 * Agrupa peticiones de repintado en un solo frame
 */
export function pintar() {
  if (rafP) return;
  rafP = requestAnimationFrame(() => { rafP = 0; pintarYa(); });
}

/**
 * Comprueba si hay cambios significativos desde el último repintado
 */
export function hayCambioSignificativo() {
  const pos = getPos();
  if (!pos) return true;
  const pe = posEfectiva();
  const hdc = rumboC();
  if (!ultimoPintado.lat || Math.abs(pe.latitude - ultimoPintado.lat) > 1e-6 || Math.abs(pe.longitude - ultimoPintado.lon) > 1e-6 || Math.abs((pe.altitude || 0) - ultimoPintado.alt) > UMBRAL_ALT) return true;
  if (Math.abs(hdc - ultimoPintado.hd) > UMBRAL_HD) return true;
  if (Math.abs(getPitF() - ultimoPintado.pitF) > UMBRAL_PIT) return true;
  if (getZoom() !== ultimoPintado.zoom) return true;
  if (getAlcance() !== ultimoPintado.alcance) return true;
  if (getVerPicos() !== ultimoPintado.verPicos) return true;
  if (getVerAldeas() !== ultimoPintado.verAldeas) return true;
  if (getUsarRelieve() !== ultimoPintado.usarRelieve) return true;
  if (getOff() !== ultimoPintado.off) return true;
  const tabK = Object.keys(getTab()).sort().join(',');
  if (tabK !== ultimoPintado.tabK) return true;
  if (getHdRaw() !== undefined) { /* hzOff/hzH check */ }
  return false;
}

/**
 * Marca el estado actual como último repintado
 */
export function marcarPintado() {
  const pe = posEfectiva();
  const hdc = rumboC();
  ultimoPintado.lat = pe.latitude;
  ultimoPintado.lon = pe.longitude;
  ultimoPintado.alt = pe.altitude || 0;
  ultimoPintado.hd = hdc;
  ultimoPintado.pitF = getPitF();
  ultimoPintado.zoom = getZoom();
  ultimoPintado.alcance = getAlcance();
  ultimoPintado.verPicos = getVerPicos();
  ultimoPintado.verAldeas = getVerAldeas();
  ultimoPintado.usarRelieve = getUsarRelieve();
  ultimoPintado.off = getOff();
  ultimoPintado.tabK = Object.keys(getTab()).sort().join(',');
  ultimoPintado.hzOff = 0; // hzOff
  ultimoPintado.hzH = 0; // hzH
}

/**
 * Repintado principal
 */
export function pintarYa() {
  if (!getPos() || !document.body.classList.contains('on')) return;

  if (!hayCambioSignificativo()) {
    actualizarEstado();
    if (getInvActivo()) pintarInv();
    if (getOcho8()) actOcho();
    return;
  }

  const fiable = rumboConfiable();
  document.body.classList.toggle('rumbo-listo', fiable);
  actualizarEstado();

  if (!fiable) {
    textoSiCambio('rumbo', 'Sin rumbo');
    document.getElementById('cintaRumbo').replaceChildren();
    cintaC = '';
    textoSiCambio('mejor', 'Esperando brújula');
    document.getElementById('mejor').style.color = '';
    document.getElementById('lista').replaceChildren();
    document.getElementById('msg').textContent = getOriN() ? 'El rumbo aún no es fiable. Mantén el móvil en vertical y calibra la brújula.' : 'Puedes buscar lugares por nombre mientras esperamos un rumbo.';
    document.getElementById('brj').textContent = getCamErr();
    document.getElementById('camReintentar').hidden = !getCamErr();
    document.getElementById('camAbrirChrome').hidden = !(getCamErr() && entornoCamara() === 'instalada');
    limpiarEtq();
    document.getElementById('sil').style.display = 'none';
    if (getInvActivo()) pintarInv();
    return;
  }

  const pe = posEfectiva();
  const hdc = rumboC();

  if (!getPanEnCurso() && Date.now() >= getPanBloq() && (!getPan() || getPan().alc !== getAlcance() || Math.abs(envolver(hdc - getPan().c)) > 25 || dst(getPan().la, getPan().lo, getPos().latitude, getPos().longitude) > 1.5 || (getPan().paso > 1 && Date.now() - getPan().t > 8000 && getOmLibres() > 120))) {
    construirPano();
  }

  document.getElementById('rumbo').textContent = Math.round(hdc) + '° · ' + Math.round(getPitF()) + '°';
  pintarCintaRumbo(hdc);
  actualizarEstado();

  const av = [];
  const prec = getPrec();
  if (prec !== null) { if (prec < 0) av.push('Brújula sin calibrar: dibuja un 8 con el móvil.'); else if (prec > 20) av.push('Brújula poco precisa (±' + Math.round(prec) + '°): dibuja un 8 con el móvil.'); }
  const nT = Object.keys(getTab()).length;
  if (!getOff() && !nT && !getOcho8() && getOriN() > 10) av.push('Brújula sin calibrar: si el rumbo va desviado, usa «Calibrar».');
  if (getOff() || nT) av.push('Calibrada: ' + fmtOff(offPara(hdc)) + (nT ? ' (' + nT + ' de 8 direcciones)' : '') + ' · declinación ' + fmtDec(declinacion()));
  if ((getOff() || nT) && Math.abs(offPara(hdc)) > 18) av.push('Corrección guardada muy grande (' + fmtOff(offPara(hdc)) + '): si el rumbo no cuadra, usa «Quitar calibración».');
  if (!getModoCoche() && Date.now() - autoT < 5000) av.push('Brújula afinada con el GPS (' + fmtOff(offPara(hdc)) + ').');
  if (getModoCoche()) av.push('🚗 Modo coche: que lo use el acompañante.' + (Date.now() - autoT < 5000 ? ' Brújula corregida con el GPS (' + fmtOff(offPara(hdc)) + ').' : ''));
  // hzAuto check
  if (false && Date.now() - 0 < 8000) av.push('📷 Rumbo corregido con el horizonte...');
  if (getOriN() > 20 && !getOriNorte()) av.unshift('⚠ Este navegador no da el rumbo respecto al norte: los resultados pueden no ser fiables. Prueba con Chrome o Safari actualizados.');
  else if (getOriN() === 0 && getOriT0() && Date.now() - getOriT0() > 4000) av.unshift('⚠ No llegan datos de la brújula. Comprueba que el móvil tiene brújula y que el navegador tiene permiso.');
  if (getCamErr()) av.unshift('📷 ' + getCamErr());

  document.getElementById('brj').textContent = av.join(' ');
  document.getElementById('camReintentar').hidden = !getCamErr();
  document.getElementById('camAbrirChrome').hidden = !(getCamErr() && entornoCamara() === 'instalada');

  const r = [], vis = null, pend = false;
  const fuera = (getPitF() < -40 || getPitF() > (getVerPicos() ? 55 : 30));

  if (!fuera && !getVerPicos()) {
    const z = (typeof getZoom() === 'number' && getZoom() > 1) ? getZoom() : 1;
    const dmax = getAlcance(), dLa = dmax / 111, dLo = dmax / (111 * Math.max(0.2, Math.cos(pe.latitude * R))), tol = Math.max(0.65, 3 / z);
    const fP = fEff(), vMaxP = Math.atan(innerHeight * 0.5 / fP) / R + 3;

    r.push(...enRecuadro(pe.latitude, pe.longitude, dLa, dLo)
      .filter(p => Math.abs(p[1] - pe.latitude) < dLa && Math.abs(p[2] - pe.longitude) < dLo)
      .map(p => {
        const k = dst(pe.latitude, pe.longitude, p[1], p[2]);
        const d = dif(brg(pe.latitude, pe.longitude, p[1], p[2]), hdc);
        const t = p[3] || 'city';
        let dv = 0, inV = true;
        if (getPan()) {
          const elC = elevC[p[1].toFixed(4) + ',' + p[2].toFixed(4)];
          if (typeof elC === 'number') {
            const el = Math.atan2(elC + 10 - getPan().H0 - Math.pow(k * 1000, 2) * CURVATURA, k * 1000) / R;
            dv = Math.abs(el - getPitF());
            if (dv > vMaxP) inV = false;
          }
        }
        const sc = Math.sqrt(d * d + 0.35 * dv * dv) + Math.min(k, 40) * 0.02;
        return { t, n: p[0], la: p[1], lo: p[2], d, k, dv, sc, inV };
      })
      .filter(p => p.inV && p.d <= tol && p.k > 0.5 && p.k <= getAlcance() && (getVerAldeas() || (p.t !== 'hamlet' && p.t !== 'isolated_dwelling')) && !((p.t === 'hamlet' || p.t === 'isolated_dwelling') && p.k > 12))
      .sort((a, b) => (a.sc - b.sc) || (a.k - b.k))
      .slice(0, getModoCoche() ? 4 : 8)
    );

    let prevVis = null;
    for (let i = 0; i < r.length; i++) {
      const v = estadoVis(r[i]);
      if (v === true) {
        if (!vis) vis = r[i];
        if (getSelVis() && r[i].n === getSelVis().n && Math.abs(r[i].la - getSelVis().la) < 1e-6 && Math.abs(r[i].lo - getSelVis().lo) < 1e-6) prevVis = r[i];
        if (vis && prevVis) break;
      }
      if (v === undefined && !vis) {
        pend = true; lanzarVis(r[i]);
        if (i + 1 < r.length && estadoVis(r[i + 1]) === undefined) lanzarVis(r[i + 1]);
        break;
      }
    }
    if (vis && prevVis && prevVis !== vis && prevVis.sc <= vis.sc + 0.45 && Date.now() - getSelVisT() < 1500) vis = prevVis;
  }

  if (vis) { if (!getSelVis() || getSelVis().n !== vis.n || Math.abs(getSelVis().la - vis.la) > 1e-6 || Math.abs(getSelVis().lo - vis.lo) > 1e-6) setSelVisT(Date.now()); }
  else setSelVisT(0);
  setSelVis(vis);
  if (vis) a2hsTrasIdentificar();

  const sinRel = getUsarRelieve() ? (vis ? (panVis(vis) === null && getSinRelK()[clave(vis)] === true) : (!getPan() && Date.now() < getBloqRel())) : false;
  const tipoVis = vis ? (vis.t === 'city' ? 'Ciudad' : vis.t === 'town' ? 'Villa' : vis.t === 'hamlet' ? 'Aldea' : vis.t === 'isolated_dwelling' ? 'Caserío' : 'Pueblo') : '';

  document.getElementById('mejor').textContent = vis ? vis.n : '—';
  document.getElementById('mejor').style.color = vis ? colorDe(vis) : '';
  document.getElementById('mejor').style.fontSize = Math.round(vis ? Math.min(26, (SZ[vis.t] || 30) * 0.75) : 24) + 'px';
  document.getElementById('lista').innerHTML = vis ? '<div class="it"><span><b style="color:' + colorDe(vis) + '">●</b> ' + tipoVis + '</span><span>' + (vis.k < 10 ? vis.k.toFixed(1) : Math.round(vis.k)) + ' km · ±' + vis.d.toFixed(1) + '°</span></div>' : '';
  document.getElementById('msg').textContent = fuera ? 'Apunta hacia el horizonte con el móvil en vertical.' : !getUsarRelieve() ? 'Relieve desactivado: se muestran los pueblos por dirección, sin comprobar si una montaña los tapa.' : vis ? (sinRel ? '⚠ Sin datos de relieve' + (getErrRel() ? ' (' + getErrRel() + ')' : '') + ': solo compruebo lo cercano (menos de 10 km).' : 'Relieve comprobado (' + getFuenteRel() + ')') : pend ? (getPanEnCurso() ? 'Descargando el relieve de la zona… ' + getPanProg() : 'Comprobando visibilidad…') : (sinRel ? 'No veo ningún pueblo cercano. Sin datos de relieve' + (getErrRel() ? ' (' + getErrRel() + ')' : '') + ' no puedo comprobar lo lejano.' : sinPueblos(pe, hdc, r));
  document.getElementById('msg').className = (!fuera && !vis && !pend && !sinRel) ? 'aviso' : '';

  if (getVerPicos()) {
    if (getPos() && !getPkCargando() && Date.now() > getPkProx() && (!getPK().length || (getPkCentro() && dst(getPos().latitude, getPos().longitude, getPkCentro().la, getPkCentro().lo) >= 20))) cargarPicos();
    const pm = (!fuera && getPK().length) ? picoMira(pe, hdc) : null;
    if (pm) a2hsTrasIdentificar();
    document.getElementById('mejor').textContent = pm ? '▲ ' + pm.n : '—';
    document.getElementById('mejor').style.color = pm ? COLPK : '';
    document.getElementById('mejor').style.fontSize = '24px';
    document.getElementById('lista').innerHTML = pm ? '<div class="it"><span><b style="color:' + COLPK + '">▲</b> Cumbre</span><span>' + Math.round(pm.e).toLocaleString('es-ES') + ' m · ' + (pm.dk < 10 ? pm.dk.toFixed(1) : Math.round(pm.dk)) + ' km</span></div>' : '';
    document.getElementById('msg').className = (getPkEstado() === 'error' || (!fuera && getPK().length && !pm && getPan())) ? 'aviso' : '';
    document.getElementById('msg').textContent = fuera ? 'Baja un poco el móvil: apunta hacia la cumbre, no al cielo.' :
      getPkEstado() === 'cargando' && !getPK().length ? 'Descargando los picos de tu zona (radio de 80 km)…' :
      getPkEstado() === 'error' && !getPK().length ? 'No pude descargar los picos (sin conexión o servidor ocupado). Reintentando…' :
      !getPK().length ? 'Aún no hay picos cargados.' :
      !getPan() ? 'Descargando el relieve de la zona… ' + getPanProg() :
      pm ? getPK().length + ' picos cargados · alcance ' + getAlcance() + ' km' :
      'Ningún pico en la mira (hasta ' + getAlcance() + ' km). Prueba a girar o pulsa «Más lejos».';
  }

  if (document.body.classList.contains('on') && !fuera) etiquetas(pe, hdc, getPm()); else limpiarEtq();
  dibujarSilueta(hdc);
  if (getInvActivo()) pintarInv();
  if (getOcho8()) actOcho();
  marcarPintado();
}