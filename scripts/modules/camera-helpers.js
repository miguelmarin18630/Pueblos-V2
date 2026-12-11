/* ============================================================
   Cámara: helpers para permisos, errores, entorno
   ============================================================ */

/**
 * Estado del permiso de cámara
 */
export async function estadoPermisoCamara() {
  try {
    if (!navigator.permissions || !navigator.permissions.query) return '';
    const p = await navigator.permissions.query({ name: 'camera' });
    return (p && p.state) || '';
  } catch (e) { return ''; }
}

/**
 * Detecta el entorno donde se ejecuta la web
 */
export function entornoCamara() {
  try {
    if (window.AndroidApp) return 'app';
    if (navigator.standalone) return 'instalada';
    if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) return 'instalada';
    if (window.matchMedia && matchMedia('(display-mode: minimal-ui)').matches) return 'instalada';
    const ua = navigator.userAgent || '';
    if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|; wv\)/i.test(ua)) return 'dentro';
  } catch (e) {}
  return 'navegador';
}

/**
 * Detecta fabricante del móvil
 */
export function fabricante() {
  try {
    const ua = navigator.userAgent || '';
    if (/Xiaomi|Redmi|POCO|MIUI|HyperOS/i.test(ua)) return 'xiaomi';
    if (/Huawei|HONOR|HarmonyOS/i.test(ua)) return 'huawei';
    if (/Samsung|SM-[A-Z]/i.test(ua)) return 'samsung';
    if (/OPPO|Realme|ColorOS/i.test(ua)) return 'oppo';
    if (/vivo|OriginOS/i.test(ua)) return 'vivo';
  } catch (e) {}
  return 'generico';
}

/**
 * Pista específica por fabricante
 */
export function pistaFabricante() {
  const f = fabricante();
  if (f === 'xiaomi') return ' En Xiaomi, revisa también Ajustes > Privacidad > Cámara y la app Seguridad.';
  if (f === 'huawei') return ' En Huawei, revisa Ajustes > Aplicaciones > Chrome > Permisos y el gestor de aplicaciones.';
  if (f === 'samsung') return ' En Samsung, revisa Ajustes > Aplicaciones > Chrome > Permisos.';
  if (f === 'oppo') return ' En Oppo/Realme, revisa Ajustes > Privacidad > Gestor de permisos.';
  if (f === 'vivo') return ' En Vivo, revisa Ajustes > Privacidad > Permisos de aplicaciones.';
  return '';
}

/**
 * Mensaje de error de cámara contextual
 */
export function mensajeCamara(e, estado) {
  const n = e && e.name ? e.name : '';
  if (n === 'NotAllowedError' || n === 'SecurityError') {
    const donde = entornoCamara();
    if (donde === 'app') return 'Cámara sin permiso en la app. Abre Ajustes > Aplicaciones > ¿Qué pueblo es? > Permisos y permite la cámara; al volver se enciende sola.';
    if (donde === 'instalada') return 'La web instalada no tiene barra de direcciones. Abre Chrome, entra en pueblos.marinweb.org, toca el candado 🔒 > Permisos > Cámara > Permitir y vuelve aquí; se enciende sola.' + pistaFabricante();
    if (donde === 'dentro') return 'Estás dentro de otra app, que no deja cambiar los permisos. Abre su menú ⋮ y elige «Abrir en Chrome»; allí permite la cámara y vuelve.';
    if (estado === 'granted') return 'Chrome ya tiene permiso, pero Android no deja usar la cámara a Chrome. Abre Ajustes > Aplicaciones > Chrome > Permisos > Cámara y permite; al volver se enciende sola.' + pistaFabricante();
    if (estado === 'denied') return 'La cámara está bloqueada para esta web. Si no ves la barra de direcciones, desliza la página hacia abajo para mostrarla y toca el candado 🔒 > Permisos > Cámara > Permitir. También vale el menú ⋮ > Configuración > Configuración de sitios > Cámara.' + pistaFabricante();
    return 'La cámara no se ha abierto. Si no ves la barra de direcciones, desliza la página hacia abajo para mostrarla, toca el candado 🔒 y permite la cámara; se enciende sola al volver.' + pistaFabricante();
  }
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No se encuentra ninguna cámara en este dispositivo.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'La cámara la está usando otra aplicación. Ciérrala e inténtalo de nuevo.';
  if (n === 'NoApi') return 'Este navegador no permite usar la cámara.';
  return 'No se pudo abrir la cámara' + (n ? ' (' + n + ')' : '') + '.';
}