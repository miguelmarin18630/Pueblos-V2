/* ============================================================
   Navegación: flecha, modo coche, GPS, rumbo efectivo, inicio
   ============================================================ */

import { R, envolver, brg, dst, fmtKm, puntoCardinal, dif } from './geometry.js';
import {
  getPos, getInvActivo, setInvActivo, getInvDest, setInvDest,
  getInvPendiente, setInvPendiente, getInvAlineadoAnt, setInvAlineadoAnt,
  getModoCoche, setModoCoche, getVelAlta, setVelAlta, getVelBaja, setVelBaja,
  getRumboGPS, setRumboGPS, getVelGPS, setVelGPS, getAutoT, setAutoT,
  getPosT, setPosT, getHdH, getWatchId, setWatchId, getStream, setStream,
  getPista, setPista, getPosElegida, setPosElegida, getPosAprox, setPosAprox as setPosAprox2,
  getPosFuente, setPosFuente, getPosFecha, setPosFecha, getUltimaPos, setUltimaPos,
  getCamErr, setCamErr, getCamBusy, setCamBusy, getCamSes, incCamSes,
  getGpsT, setGpsT, getGpsAvT, setGpsAvT, getIniciando, setIniciando,
  getInicioSesion, setInicioSesion, getIniciarTimer, setIniciarTimer,
  getUbiEspera, setUbiEspera, getPosAprox as getPosAproxState,
  setPosAprox as setPosAproxState2, getPosFuente as getPosFuenteState,
  setPosFuente as setPosFuenteState, getPosFecha as getPosFechaState,
  setPosFecha as setPosFechaState, getOriT0, setOriT0, getUltimo, setUltimo,
  getVerPicos, setVerPicos, getZoom, setZoom, getOff, setOff, getTab, setTab,
  getPit, getHdRaw, getUltimaPos as getUltimaPosState, setUltimaPos as setUltimaPosState,
  getPosElegida as getPosElegidaState, setPosElegida as setPosElegidaState,
  getPosAprox as getPosAproxState2, setPosAprox as setPosAproxState3,
  getPosFuente as getPosFuenteState2, setPosFuente as setPosFuenteState2,
  getPosFecha as getPosFechaState2, setPosFecha as setPosFechaState2,
  getIniciarTimer as getIniciarTimerState, setIniciarTimer as setIniciarTimerState,
  getUbiEspera as getUbiEsperaState, setUbiEspera as setUbiEsperaState,
  getIniciando as getIniciandoState, setIniciando as setIniciandoState,
  getInicioSesion as getInicioSesionState, setInicioSesion as setInicioSesionState,
  getOriT0 as getOriT0State, setOriT0 as setOriT0State,
  getUltimo as getUltimoState, setUltimo as setUltimoState,
  getVerPicos as getVerPicosState, setVerPicos as setVerPicosState,
  getZoom as getZoomState, setZoom as setZoomState, getOff as getOffState,
  setOff as setOffState, getTab as getTabState, setTab as setTabState,
  getPit as getPitState, getHdRaw as getHdRawState
} from './state.js';
import { rumboConfiable, getHd, getPitF, hzPara } from './compass.js';
import { offPara, guardarOff } from './calibration.js';
import { declinacion } from './declination.js';
import { mostrarInvFlecha } from './ui-helpers.js';
import { pan, panEnCurso, panBloq, panGen, construirPano } from './relief.js';
import { getAlcance, getUsarRelieve } from './state.js';
import { cargarCatalogoPueblos, masPueblos } from './data.js';
import { pedirPos, pedirPosWatch, esperarUbicacion } from '../ubicacion.js';
import { pantallaEncendida, camara } from './camera.js';
import { cargarPicos } from './peaks.js';
import { avisar, cerrarMas, cerrarOcho, a2hsTrasIdentificar, consejosPrimeraVez, $, textoSiCambio } from './ui-helpers.js';
import { cerrarBuscador } from './search.js';
import { limpiarEtq } from './labels.js';
import { calVista } from './calibration.js';
import { actualizarConteos } from './data-helpers.js';
import { liberarPermisosAndroid, pedirPermisosAndroid, permisosAndroidYa } from './android-helpers.js';
import { migrarDecl } from './declination.js';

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
      if (Date.now() - getGpsT() > 10000) { setGpsT(Date.now()); guardarOff(); }
    }
  }
}

/**
 * Mensaje cuando no hay permiso de ubicación
 */
function msgSinPermisoUbic() {
  return window.AndroidApp
    ? "Sin permiso de ubicación. Ve a Ajustes de Android > Aplicaciones > ¿Qué pueblo es? > Permisos > Ubicación y permítelo (mejor «Solo al usar la app»), con la ubicación del móvil activada."
    : "Sin permiso de ubicación. Actívalo en los ajustes del navegador o del móvil y vuelve a intentarlo; si sigue bloqueado, en el aviso puedes elegir tu pueblo de la lista y entrar igualmente.";
}

/**
 * Mensaje según error de ubicación
 */
function msgSinUbic(e) {
  const c = e && e.code;
  if (c === 1) return msgSinPermisoUbic();
  if (c === 2) return "La ubicación no está disponible ahora. Activa la ubicación/GPS del móvil, sal al exterior si estás bajo techo y vuelve a intentarlo.";
  return "No pude obtener la ubicación (tardó demasiado). Activa el GPS/ubicación del móvil, sal al exterior y vuelve a intentarlo.";
}

/**
 * Inicia identificación con aviso de permisos
 */
export async function iniciarConAviso() {
  if (getIniciando() || getWatchId() !== null) return;
  textoSiCambio("inicioError", "");
  let visto = false;
  try { visto = localStorage.getItem("permisosVistos") === "1"; } catch (e) {}
  if (visto || permisosAndroidYa()) { await iniciar(); return }
  $("permisos").style.display = "flex";
  $("permok").focus();
}

/**
 * Iniciar el visor
 */
export async function iniciar() {
  if (getIniciando() || getWatchId() !== null || document.body.classList.contains("on")) return;
  const sesion = new AbortController();
  setInicioSesion(sesion);
  setIniciando(true);
  $("go").disabled = true;
  $("go").setAttribute("aria-busy", "true");
  textoSiCambio("inicioEstado", "Comprobando permisos y ubicación…");
  setIniciarTimer(setTimeout(function() {
    textoSiCambio("inicioEstado", "La ubicación está tardando. Puedes cancelar o esperar.");
  }, 16000));
  try {
    if (window.AndroidApp) await pedirPermisosAndroid();
    if (!sesion.signal.aborted) await iniciar2(sesion.signal);
  } catch (e) {
    if (!sesion.signal.aborted) textoSiCambio("inicioError", "No se pudo abrir el visor. Comprueba los permisos y vuelve a intentarlo.");
  } finally {
    if (getInicioSesion() === sesion) {
      cancelarInicio();
      if (!document.body.classList.contains("on")) desactivarInv();
    }
  }
}

/**
 * Segunda fase de inicio: brújula + GPS + cámara
 */
async function iniciar2(signal) {
  $("msg").textContent = "Comprobando permisos…";
  // La petición de permiso de brújula es exclusiva de iOS/Safari
  let esIOS = false;
  try {
    esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  } catch (e) {}
  try {
    if (esIOS && typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      const s = await DeviceOrientationEvent.requestPermission();
      if (signal.aborted) return;
      if (s !== "granted") textoSiCambio("inicioEstado", "Sin permiso de brújula. Puedes usar el catálogo o abrir el visor sin identificación.");
    }
  } catch (e) { textoSiCambio("inicioEstado", "Sin acceso a brújula en este navegador."); }
  if (signal.aborted) return;
  if (!navigator.geolocation && !getPosElegida()) { textoSiCambio("inicioError", "Ubicación no disponible. Elige un origen en Buscar un lugar."); return }
  $("msg").textContent = "Obteniendo tu ubicación… (acepta el permiso si te lo pide)";
  // Varios intentos: rápido (red/caché) → alta precisión → watchPosition → permisivo
  const intentos = [
    { opts: { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }, ms: 11000, txt: "Obteniendo tu ubicación…" },
    { opts: { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }, ms: 16000, txt: "Afinando la ubicación (GPS)…" },
    { watch: 1, opts: { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }, ms: 16000, txt: "Buscando ubicación…" },
    { opts: { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }, ms: 21000, txt: "Intentando de nuevo con GPS…" }
  ];
  function posDesdeAndroid() {
    try {
      if (!window.AndroidApp || !AndroidApp.ubicacion) return null;
      const s = AndroidApp.ubicacion(); if (!s) return null;
      const k = s.split(","); const la = +k[0], lo = +k[1], ac = +k[2], al = +k[3];
      if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
      if (la === 0 && lo === 0) return null;
      return { coords: { latitude: la, longitude: lo, accuracy: isFinite(ac) ? ac : 200, altitude: isFinite(al) ? al : null, altitudeAccuracy: null, heading: null, speed: null }, guardada: true };
    } catch (e) { return null; }
  }
  let p0 = null, aproximada = false;
  // Elegir el pueblo en la lista es una salida garantizada
  if (getPosElegida() && Date.now() - getPosElegida().t < 120000) {
    aproximada = true; p0 = getPosElegida(); setPosElegida(null);
    $("msg").textContent = "Entrando con la ubicación aproximada de " + (p0.nombre || "tu pueblo") + "…";
  }
  // En la app Android, prueba primero la última ubicación conocida del sistema
  if (!aproximada && window.AndroidApp) { p0 = posDesdeAndroid(); }
  for (let i = 0; !aproximada && (!p0 || p0.error) && i < intentos.length; i++) {
    $("msg").textContent = intentos[i].txt + " (acepta el permiso si te lo pide)";
    p0 = intentos[i].watch ? await pedirPosWatch(intentos[i].opts, intentos[i].ms, signal) : await pedirPos(intentos[i].opts, intentos[i].ms, signal);
    if (signal.aborted) return;
    if (p0 && !p0.error) break;
    if (p0 && p0.error && p0.error.code === 1) break;
    // Reintento con ubicación del sistema en Android
    if (window.AndroidApp) { const pa = posDesdeAndroid(); if (pa) { p0 = pa; break; } }
  }
  if (!aproximada && window.AndroidApp && (!p0 || p0.error)) { const pa2 = posDesdeAndroid(); if (pa2) p0 = pa2; }
  if (!p0 || p0.error) {
    $("msg").textContent = msgSinUbic(p0 && p0.error);
    clearTimeout(getIniciarTimer());
    const pu = await esperarUbicacion(p0 && p0.error);
    if (signal.aborted) return;
    if (!pu || pu.error) { $("msg").textContent = msgSinUbic(pu && pu.error); return }
    p0 = pu;
    if (pu.aproximada) aproximada = true;
  }
  (function(p) {
    if (signal.aborted) return;
    setPos(p.coords); setUltimaPos(p.coords); setPosT(Date.now());
    setPosFecha(p.timestamp || p.t || Date.now());
    setPosAprox(aproximada || Boolean(p.guardada));
    setPosFuente(aproximada ? "manual" : p.guardada ? "guardada" : "gps");
    if (getPosFuente() === "gps") { const pos = getPos(); guardarPosUbic(pos, getPosFecha()); }
    migrarDecl(); $("go").style.display = "none"; $("msg").textContent = "Ubicación obtenida.";
    // Al iniciar la localización, la corrección con el horizonte y el afinar sola
    // arrancan siempre desde cero (ya no dependen de ajustes opcionales).
    cargarCatalogoPueblos().then(function() { if (getPos()) masPueblos(); });
    document.body.classList.add("on");
    camara();
    pantallaEncendida(true); consejosPrimeraVez(); actualizarConteos();
    // Si el usuario pidió una búsqueda direccional antes de tener GPS, se activa ahora
    if (getInvPendiente() && getInvDest()) {
      setInvPendiente(false);
      document.body.classList.add("buscando");
      setInvActivo(true);
      pintarInv();
    }
    // Sigue tu posición y recarga los pueblos al alejarte 30 km de la última descarga
    if (navigator.geolocation) {
      setWatchId(navigator.geolocation.watchPosition(function(q) {
        if (!document.body.classList.contains("on")) return;
        setPos(q.coords); setUltimaPos(q.coords); setPosT(Date.now()); setPosFecha(q.timestamp || Date.now());
        setPosFuente("gps"); setPosAprox(false);
        guardarPosUbic(q.coords, q.timestamp || Date.now()); migrarDecl(); actualizarMarcha(q.coords);
        clearTimeout(getGpsVence());
        setGpsVence(setTimeout(pintar, 30100));
        pintar();
        const ultimo = getUltimo();
        if (!ultimo || dst(getPos().latitude, getPos().longitude, ultimo.la, ultimo.lo) > 30) masPueblos();
        if (getVerPicos()) { cargarPicos(); }
      }, function(e) {
        if (getPosAprox() && (!e || e.code === 1)) return;
        if (getPosFuente() === "gps") { setPosFuente("guardada"); pintar(); }
        if (Date.now() - getGpsAvT() < 20000) return; setGpsAvT(Date.now());
        avisar(e.code === 1 ? "📍 Se ha retirado el permiso de ubicación: los resultados no se actualizarán." : "📍 Señal GPS perdida: uso la última posición conocida.", 6000);
      }, { enableHighAccuracy: true, maximumAge: 5000 }));
    }
    setOriT0(Date.now()); pintar(); setTimeout(pintar, 4500);
    window.addEventListener("deviceorientationabsolute", onOri, true);
    window.addEventListener("deviceorientation", onOri, true);
  })(p0);
}

/**
 * Cancelar inicio
 */
export function cancelarInicio() {
  clearTimeout(getIniciarTimer());
  setIniciando(false);
  $("go").disabled = false;
  $("go").setAttribute("aria-busy", "false");
  $("go").style.display = "";
  textoSiCambio("inicioEstado", "");
  textoSiCambio("inicioError", "");
  const sesion = getInicioSesion();
  if (sesion) sesion.abort();
}

/**
 * Salir completamente (apaga GPS, cámara, brújula)
 */
export function salir() {
  setWatchId(null);
  if (getStream()) { getStream().getTracks().forEach(t => t.stop()); setStream(null); setPista(null); }
  // Remove orientation listeners
  document.body.classList.remove('on');
  document.body.classList.remove('calibrando');
  cerrarMas();
  cerrarOcho();
  calVista(0);
  setVerPicos(false);
  setZoom(1);
  // Reset all state
  setPos(null); setUltimaPos(null); setPosElegida(null);
  setModoCoche(false); setVelAlta(0); setVelBaja(0); setRumboGPS(null);
  liberarPermisosAndroid();
}

/**
 * Configura manejadores de botones principales
 */
export function initMainHandlers() {
  const go = document.getElementById('go');
  if (go) go.onclick = iniciarConAviso;
  const cancelarInicioBtn = document.getElementById('cancelarInicio');
  if (cancelarInicioBtn) cancelarInicioBtn.onclick = function() {
    if (getUbiEspera()) getUbiEspera().fin(null);
    cancelarInicio();
    desactivarInv();
    $("go").focus();
  };
  const permok = document.getElementById('permok');
  if (permok) permok.onclick = function() {
    $("permisos").style.display = "none";
    try { localStorage.setItem("permisosVistos", "1"); } catch (e) {}
    iniciar();
  };
  const permno = document.getElementById('permno');
  if (permno) permno.onclick = function() {
    $("permisos").style.display = "none";
    desactivarInv();
    $("go").focus();
  };
}

// Helper para maxDif (usado en actualizarMarcha)
function maxDif(arr) {
  if (!arr.length) return 0;
  let max = arr[0], min = arr[0];
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > max) max = arr[i];
    if (arr[i] < min) min = arr[i];
  }
  return max - min;
}