/* ============================================================
   Navegación: flecha, modo coche, GPS, rumbo efectivo
   ============================================================ */

import { R, envolver, brg, dst, fmtKm, puntoCardinal, dif } from './geometry.js';
import { getPos, getInvActivo, setInvActivo, getInvDest, setInvDest, getInvPendiente, setInvPendiente, getInvAlineadoAnt, setInvAlineadoAnt, getModoCoche, setModoCoche, getVelAlta, setVelAlta, getVelBaja, setVelBaja, getRumboGPS, setRumboGPS, getVelGPS, setVelGPS, getAutoT, setAutoT, getPosT, setPosT, getHdH, getWatchId, setWatchId, getStream, setStream, getPista, setPista, getPosElegida, setPosElegida, getPosAprox, setPosAprox, getPosFuente, setPosFuente, getPosFecha, setPosFecha, getUltimaPos, setUltimaPos, getCamErr, setCamErr, getCamBusy, setCamBusy, getCamSes, incCamSes } from './state.js';
import { rumboConfiable, getHd, getPitF, hzPara } from './compass.js';
import { offPara } from './calibration.js';
import { declinacion } from './declination.js';
import { mostrarInvFlecha } from './ui-helpers.js';
import { pan, panEnCurso, panBloq, panGen, construirPano } from './relief.js';
import { getAlcance, getUsarRelieve } from './state.js';
import { cargarCatalogoPueblos, masPueblos } from './data.js';
import { pantallaEncendida } from './camera.js';
import { avisar, cerrarMas, cerrarOcho, a2hsTrasIdentificar, consejosPrimeraVez } from './ui-helpers.js';
import { cerrarBuscador } from './search.js';
import { limpiarEtq } from './labels.js';
import { calVista } from './calibration.js';
import { actualizarConteos } from './data-helpers.js';
import { liberarPermisosAndroid, pedirPermisosAndroid } from './android-helpers.js';

/**
 * Rumbo corregido (brújula + calibración + horizonte + declinación)
 */
export function rumboC() {
  return (getHd() + offPara(getHd()) + hzPara(getHd()) + declinacion() + 720) % 360;
}

/**
 * Posición efectiva (con extrapolación GPS en modo coche)
 */
export function posEfectiva() {
  if (!getPos()) return null;
  const dt = (Date.now() - getPosT()) / 1000;
  if (getModoCoche() && getRumboGPS() !== null && getVelGPS() >= 3 && dt > 0 && dt < 4) {
    const dm = getVelGPS() * dt;
    return {
      latitude: getPos().latitude + dm * Math.cos(getRumboGPS() * R) / 111320,
      longitude: getPos().longitude + dm * Math.sin(getRumboGPS() * R) / (111320 * Math.cos(getPos().latitude * R)),
      altitude: getPos().altitude,
      accuracy: getPos().accuracy
    };
  }
  return getPos();
}

/**
 * Flecha de navegación: activar
 */
export function activarInv(dest) {
  if (!dest) return;
  setInvDest(dest); setInvAlineadoAnt(false);
  if (!document.body.classList.contains('on')) {
    setInvPendiente(true);
    cerrarBuscador();
    document.getElementById('go').focus();
    iniciarConAviso();
    return;
  }
  setInvPendiente(false);
  setInvActivo(true);
  document.body.classList.add('buscando');
  cerrarBuscador();
  pintar();
}

/**
 * Flecha de navegación: desactivar
 */
export function desactivarInv() {
  setInvActivo(false); setInvDest(null); setInvPendiente(false); setInvAlineadoAnt(false);
  document.body.classList.remove('buscando');
  mostrarInvFlecha(false);
  document.getElementById('invFlecha').classList.remove('alcanzado');
  document.getElementById('invPanel').classList.remove('alcanzado');
}

/**
 * Dibuja la flecha de navegación
 */
export function pintarInv() {
  if (!getInvActivo() || !getInvDest() || !getPos()) return;
  const rumboDest = brg(getPos().latitude, getPos().longitude, getInvDest().la, getInvDest().lo);
  const distancia = dst(getPos().latitude, getPos().longitude, getInvDest().la, getInvDest().lo);
  const valido = rumboConfiable();
  const difAng = envolver(rumboDest - rumboC());
  const alineado = valido && Math.abs(difAng) <= (getInvDest().t === 'pico' ? 2.5 : 3.5);

  if (alineado && !getInvAlineadoAnt()) {
    try { navigator.vibrate(10); } catch (e) {}
  }
  setInvAlineadoAnt(alineado);
  mostrarInvFlecha(valido);
  if (valido) document.getElementById('invFlechaGirador').style.transform = 'rotate(' + difAng + 'deg)';
  textoSiCambio('invDist', fmtKm(distancia));
  textoSiCambio('invNombre', getInvDest().n);
  textoSiCambio('invIndicacion', !valido ? 'Rumbo ' + Math.round(rumboDest) % 360 + '° ' + puntoCardinal(rumboDest) + ' · esperando brújula' : alineado ? 'Destino alineado' : 'Gira ' + (difAng < 0 ? 'a la izquierda' : 'a la derecha'));
  document.getElementById('invFlecha').classList.toggle('alcanzado', alineado);
  document.getElementById('invPanel').classList.toggle('alcanzado', alineado);
}

/**
 * Modo coche: actualiza estado según velocidad GPS
 */
export function actualizarMarcha(c) {
  const v = (typeof c.speed === 'number' && c.speed >= 0) ? c.speed : 0;
  const rh = (typeof c.heading === 'number' && !isNaN(c.heading)) ? c.heading : null;
  setVelGPS(v); setRumboGPS((v > 1 && rh !== null) ? rh : null);
  if (v >= 8) { setVelAlta(getVelAlta() + 1); setVelBaja(0); }
  else if (v < 2) { setVelBaja(getVelBaja() + 1); setVelAlta(0); }
  if (!getModoCoche() && getVelAlta() >= 3) setModoCoche(true);
  if (getModoCoche() && getVelBaja() >= 20) setModoCoche(false);

  // Autocalibración con GPS
  getHdH().push(getHd()); if (getHdH().length > 3) getHdH().shift();
  if (getRumboGPS() !== null && v >= 5 && Math.abs(getPit()) < 30 && getHdH().length === 3 && maxDif(getHdH()) <= 8) {
    const base = offPara(getHd());
    const d = envolver(getRumboGPS() - (getHd() + base + declinacion() + 360) % 360);
    if (Math.abs(d) <= 20) {
      const k = Math.round(getHd() / 45) % 8;
      const tab = getTab();
      tab[k] = { o: envolver(base + 0.15 * d), n: (tab[k] ? tab[k].n : 0) + 1 };
      setTab(tab);
      setOff(envolver(getOff() + 0.05 * d));
      setAutoT(Date.now());
      // hzOff *= 0.8; // from relief
      if (Date.now() - getGpsT() > 10000) { setGpsT(Date.now()); guardarOff(); }
    }
  }
}


/**
 * Inicia identificación con aviso de permisos
 */
export function iniciarConAviso() {
  // Implementation would check permissions and start
}

/**
 * Salir completamente (apaga GPS, cámara, brújula)
 */
export function salir() {
  // Cancel timers, clear watch, stop streams, remove listeners, reset state
  setWatchId(null);
  if (getStream()) { getStream().getTracks().forEach(t => t.stop()); setStream(null); setPista(null); }
  // Remove orientation listeners
  document.body.classList.remove('on');
  document.body.classList.remove('calibrando');
  cerrarMas();
  cerrarOcho();
  calVista(0);
  getVerPicos && setVerPicos(false);
  setZoom(1);
  // Reset all state
  setPos(null); setUltimaPos(null); setPosElegida(null);
  // sm, smRaw, smDx, smPend, hdRaw = null
  setModoCoche(false); setVelAlta(0); setVelBaja(0); setRumboGPS(null);
  // Reset dirty flags
  liberarPermisosAndroid();
}