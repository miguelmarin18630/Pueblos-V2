/* ============================================================
   UI Helpers: avisos, guía, A2HS, utilidades DOM
   ============================================================ */

let tToast = null, tCons = null;

/**
 * Muestra un aviso temporal (toast)
 */
export function avisar(txt, ms) {
  const t = document.getElementById('toast');
  t.textContent = txt; t.className = ''; void t.offsetWidth; t.className = 'v';
  clearTimeout(tToast);
  tToast = setTimeout(() => { t.className = ''; }, ms || 6200);
}

/**
 * Muestra la guía interactiva
 */
export function mostrarGuia(conPermisos) {
  document.getElementById('guiaPerm').style.display = conPermisos ? 'block' : 'none';
  document.getElementById('guia').style.display = 'flex';
  document.getElementById('guia').scrollTop = 0;
  document.getElementById('guiaok').focus();
}

/**
 * Consejos de primera visita (una sola vez)
 */
export function consejosPrimeraVez() {
  let visto = true;
  try { visto = localStorage.getItem('guiaVista') === '1'; } catch (e) {}
  if (visto) return;
  clearTimeout(tCons);
  tCons = setTimeout(() => {
    if (document.getElementById('permisos').style.display === 'flex') return;
    try { localStorage.setItem('guiaVista', '1'); } catch (e) {}
    mostrarGuia(false);
  }, 1500);
}

/**
 * A2HS: Añadir a pantalla de inicio
 */
export let a2hsEv = null, a2hsT = 0, a2hsVisto = false;

export function a2hsEsIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function a2hsInstalada() {
  try {
    if (window.AndroidApp || navigator.standalone === true) return true;
    if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) {}
  return false;
}

export function a2hsOcultar() {
  const c = document.getElementById('a2hs');
  if (!c) return;
  c.className = ''; c.setAttribute('aria-hidden', 'true');
}

export function a2hsMarcar() {
  a2hsVisto = true;
  try { localStorage.setItem('a2hs', '1'); } catch (e) {}
}

export function a2hsAbrir(forzar) {
  a2hsT = 0;
  if (a2hsInstalada()) return;
  const ios = a2hsEsIOS(), nat = !!a2hsEv;
  if (!ios && !nat && !forzar) return;
  if (!forzar && !document.body.classList.contains('on')) return;
  const c = document.getElementById('a2hs');
  if (!c) return;
  if (!forzar) a2hsMarcar();
  document.getElementById('a2hsPasos').hidden = !ios;
  document.getElementById('a2hsMenu').hidden = ios || nat;
  document.getElementById('a2hsP').hidden = ios;
  document.getElementById('a2hsOk').hidden = !(nat && !ios);
  document.getElementById('a2hsNo').textContent = (nat && !ios) ? 'Ahora no' : 'Entendido';
  c.className = 'v'; c.setAttribute('aria-hidden', 'false');
}

export function a2hsTrasIdentificar() {
  if (a2hsVisto || a2hsT || a2hsInstalada()) return;
  if (!a2hsEsIOS() && !a2hsEv) return;
  a2hsT = setTimeout(() => { a2hsAbrir(false); }, 6000);
}

export function a2hsPedir() {
  const e = a2hsEv; a2hsEv = null;
  if (!e) { a2hsAbrir(true); return; }
  try {
    e.prompt();
    if (e.userChoice) e.userChoice.then(() => a2hsOcultar(), () => a2hsOcultar());
    else a2hsOcultar();
  } catch (x) { a2hsOcultar(); }
}

export function a2hsBoton() {
  const b = document.getElementById('a2hsBtn');
  if (!b) return;
  b.hidden = a2hsInstalada();
}

/**
 * Acceso seguro a elemento por ID (devuelve div suelto si no existe)
 */
export function $(id) {
  const e = document.getElementById(id);
  if (e) return e;
  try { (window.__idsFaltan = window.__idsFaltan || []).push(id); console.warn('Falta el elemento #' + id + ' en index.html'); } catch (x) {}
  return document.createElement('div');
}

/**
 * Actualiza texto solo si cambió
 */
export function textoSiCambio(id, texto) {
  const el = $(id);
  if (el.textContent !== texto) el.textContent = texto;
}

/**
 * Escape HTML
 */
export function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

/**
 * Guarda visibilidad en localStorage (throttled)
 */
let gV = 0;
const visCache = {}, visUso = {};
export function guardarVis(fuerza) {
  if (!fuerza && Date.now() - gV < 5000) return;
  gV = Date.now();
  const ks = Object.keys(visCache);
  if (ks.length > 2500) {
    ks.sort((a, b) => (visUso[a] || 0) - (visUso[b] || 0));
    ks.slice(0, 500).forEach(k => { delete visCache[k]; delete visUso[k]; });
  }
  try { localStorage.setItem('vis', JSON.stringify(visCache)); } catch (e) {}
}

export function getVisCache() { return visCache; }
export function getVisUso() { return visUso; }

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarVis(true); });
}

/**
 * Modal management
 */
const dialogos = [
  ['conf', 'confno'], ['offlineDialog', 'offlineCerrar'], ['ayuda', 'ayudaCerrar'],
  ['permisos', 'permno'], ['buscar', 'buscarCerrar'], ['ubica', 'ubicaCerrar'],
  ['guia', 'guiaok'], ['adios', 'volver'], ['anadir', 'acerra'], ['masSheet', 'masCerrar']
];
let focoAnterior = null, dialogoActual = null, inactivos = [];

export function modalActivo() {
  return dialogos.find(par => {
    const nodo = $(par[0]);
    return !nodo.hidden && getComputedStyle(nodo).display !== 'none' && nodo.getClientRects().length;
  });
}

export function sincronizarModal() {
  const activo = modalActivo(), modal = activo ? $(activo[0]) : null;
  if (modal !== dialogoActual) {
    inactivos.forEach(nodo => { nodo.inert = false; });
    inactivos = [];
    dialogoActual = modal;
    if (modal) {
      for (let nodo = modal; nodo && nodo !== document.body; nodo = nodo.parentElement) {
        Array.from(nodo.parentElement.children).forEach(hermano => {
          if (hermano !== nodo && !hermano.inert && hermano instanceof HTMLElement) {
            hermano.inert = true; inactivos.push(hermano);
          }
        });
      }
    } else if (focoAnterior && focoAnterior.getClientRects().length) {
      focoAnterior.focus(); focoAnterior = null;
    }
  }
  if (modal && !modal.contains(document.activeElement)) $(activo[1]).focus();
}

if (typeof document !== 'undefined') {
  document.addEventListener('focusin', e => {
    const activo = modalActivo();
    if (!activo) { if (e.target instanceof HTMLElement) focoAnterior = e.target; return; }
    if (!$(activo[0]).contains(e.target)) $(activo[1]).focus();
  });

  document.addEventListener('keydown', e => {
  const activo = modalActivo();
  if (!activo) {
    if (e.key === 'Escape' && document.getElementById('cal').style.display === 'block') document.getElementById('calcerrar').onclick();
    return;
  }
  if (e.key === 'Escape') { e.preventDefault(); $(activo[1]).click(); return; }
  if (e.key !== 'Tab') return;
  const modal = $(activo[0]);
  const controles = Array.from(modal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], iframe'))
    .filter(n => n.tabIndex >= 0 && n.getClientRects().length);
  if (!controles.length) return;
  const indice = controles.indexOf(document.activeElement);
  if (activo[0] === 'ayuda' && indice >= 0 && indice < controles.length - 1 && !e.shiftKey) return;
  e.preventDefault();
  const siguiente = indice < 0 ? (e.shiftKey ? controles.length - 1 : 0) : (indice + (e.shiftKey ? -1 : 1) + controles.length) % controles.length;
  controles[siguiente].focus();
}, true);
}

if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  const cambiosModal = new MutationObserver(sincronizarModal);
  dialogos.forEach(par => cambiosModal.observe($(par[0]), { attributes: true, attributeFilter: ['style', 'hidden', 'class'] }));
  const buscarLista = document.getElementById('buscarLista');
  if (buscarLista) cambiosModal.observe(buscarLista, { childList: true });
}

/**
 * Ajusta la posición de la mira en el panel de calibración
 */
export function ajustarMira() {
  const cal = document.getElementById('cal');
  if (!cal) return;
  const calRect = cal.getBoundingClientRect();
  const mira = document.getElementById('mira');
  if (!mira) return;
  const miraRect = mira.getBoundingClientRect();
  if (calRect.top < innerHeight / 2 && calRect.bottom > innerHeight / 2) {
    mira.style.top = 'auto';
    mira.style.bottom = (innerHeight - calRect.top) + 'px';
  } else {
    mira.style.top = '';
    mira.style.bottom = '';
  }
}

/**
 * Muestra u oculta la flecha de navegación
 */
export function mostrarInvFlecha(visible) {
  const el = document.getElementById('invFlecha');
  if (el) el.style.display = visible ? 'flex' : 'none';
}

/**
 * Cierra el panel "Más"
 */
export function cerrarMas() {
  const s = document.getElementById('masSheet'), b = document.getElementById('masBackdrop'), btn = document.getElementById('masBtn');
  if (s) s.hidden = true;
  if (b) b.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

/**
 * Cierra el panel del 8 (calibración de brújula)
 */
export function cerrarOcho() {
  window.ochoActivo = false;
}