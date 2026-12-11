/* ============================================================
   Android app helpers: permisos, ubicación nativa
   ============================================================ */

/**
 * Verifica si los permisos ya están concedidos en la app Android
 */
export function permisosAndroidYa() {
  try { return !!(window.AndroidApp && AndroidApp.permisosConcedidos && AndroidApp.permisosConcedidos() === '1'); } catch (e) { return false; }
}

/**
 * Pide permisos de Android (ubicación y cámara)
 */
export function pedirPermisosAndroid() {
  if (!(window.AndroidApp && AndroidApp.pedirPermisos)) return Promise.resolve(true);
  try {
    if (AndroidApp.permisosConcedidos && AndroidApp.permisosConcedidos() === '1') return Promise.resolve(true);
  } catch (e) {}
  return new Promise(res => {
    let hecho = false;
    const fin = ok => {
      if (hecho) return;
      hecho = true;
      if (window.esperaPermAndroid === fin) window.esperaPermAndroid = null;
      res(!!ok);
    };
    window.esperaPermAndroid = fin;
    try { AndroidApp.pedirPermisos(); } catch (e) { fin(false); }
    setTimeout(() => { if (window.esperaPermAndroid === fin) fin(false); }, 30000);
  });
}

/**
 * Libera permisos de Android al terminar
 */
export function liberarPermisosAndroid() {
  if (document.body.classList.contains('on')) return false;
  if (window.AndroidApp && AndroidApp.liberar) { try { AndroidApp.liberar(); } catch (e) {} }
  return true;
}

/**
 * Obtiene última ubicación del sistema Android
 */
export function posDesdeAndroid() {
  try {
    if (!window.AndroidApp || !AndroidApp.ubicacion) return null;
    const s = AndroidApp.ubicacion(); if (!s) return null;
    const k = s.split(','); const la = +k[0], lo = +k[1], ac = +k[2], al = +k[3];
    if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
    if (la === 0 && lo === 0) return null;
    return { coords: { latitude: la, longitude: lo, accuracy: isFinite(ac) ? ac : 200, altitude: isFinite(al) ? al : null, altitudeAccuracy: null, heading: null, speed: null }, guardada: true };
  } catch (e) { return null; }
}

if (typeof window !== 'undefined') {
  /**
   * Hook llamado desde la app Android al responder diálogo de permisos
   */
  window.__permisosAndroid = function(ok) {
    try {
      const concedidos = (ok === true || ok === false) ? ok : true;
      if (window.esperaPermAndroid) window.esperaPermAndroid(concedidos);
      if (concedidos && window.ubiEspera && !window.ubiEspera.hecho()) window.ubiEspera.reintentar();
      if (concedidos && typeof document !== 'undefined' && document.body.classList.contains('on') && !window.stream && window.camErr) camara();
    } catch (e) {}
  };

  // Actualiza texto del botón de ajustes en app Android
  if (window.AndroidApp) {
    try { const bAjustes = document.getElementById('ubicaAjustes'); if (bAjustes) bAjustes.textContent = 'Permitir ubicación y cámara'; } catch (e) {}
  }
}