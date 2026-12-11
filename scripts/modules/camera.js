/* ============================================================
   Cámara: streaming, zoom, enfoque, estabilizador
   ============================================================ */

import { getStream, setStream, getPista, setPista, getZoom, setZoom, getZMax, setZMax, getCapZoom, setCapZoom, getModosFoco, setModosFoco, getCapDist, setCapDist, getStab, setStab, getStabX, setStabX, getStabY, setStabY, getStabEsc, setStabEsc, getPit, getPitF, getHdRaw, getHd, getPos, getVerPicos, getAlcance } from './state.js';
import { fmtZoom, fEff } from './geometry.js';
import { avisar } from './ui-helpers.js';
import { entornoCamara, fabricante, pistaFabricante, mensajeCamara, estadoPermisoCamara } from './camera-helpers.js';

// Estado local del módulo
let pz = null, pzFin = 0, tFoco = null, tZ = null, ultRef = 0, rafS = 0;

/**
 * Inicia la cámara trasera
 */
export async function camara(keep) {
  // camBusy check would come from state
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { name: 'NoApi' };
    let st;
    try {
      st = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
    } catch (e1) {
      st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    }
    // Check if session still valid
    const v = document.getElementById('cam');
    v.srcObject = st;
    await v.play();
    if (!document.body.classList.contains('on')) return;

    const newPista = st.getVideoTracks()[0];
    setPista(newPista);
    setStream(st);

    let cp = {};
    try { cp = newPista.getCapabilities ? newPista.getCapabilities() : {}; } catch (e) {}
    setCapZoom(cp.zoom || null);
    setModosFoco(cp.focusMode || []);
    setCapDist(cp.focusDistance || null);
    setZMax(getCapZoom() ? getCapZoom().max : 6);

    aplicarZoom(keep ? getZoom() : 1);
    iniciarFoco();
    // camErr = ''; camBusy = false; // from state
    try { pintar(); } catch (e2) {}
  } catch (e) {
    if (st) { st.getTracks().forEach(t => t.stop()); setStream(null); setPista(null); document.getElementById('cam').srcObject = null; }
    const est = await estadoPermisoCamara();
    // camBusy = false; camErr = mensajeCamara(e, est);
    try { pintar(); } catch (e2) {}
  }
}

/**
 * Aplica zoom (hardware o CSS)
 */
export function aplicarZoom(z) {
  const zoom = Math.max(1, Math.min(getZMax(), z));
  setZoom(zoom);
  setStabEsc(stabEscala());
  if (getCapZoom() && getPista()) {
    try {
      getPista().applyConstraints({ advanced: [{ zoom }] }).catch(() => { setCapZoom(null); aplicarZoom(zoom); });
    } catch (e) { setCapZoom(null); aplicarZoom(zoom); }
  }
  aplicarTransformCam();
  document.getElementById('zval').textContent = fmtZoom(zoom);
  clearTimeout(tZ);
  tZ = setTimeout(() => { if (getPista() && getModosFoco().length) enfocar(); }, 600);
}

/**
 * Escala del estabilizador según zoom
 */
export function stabEscala() {
  return 1 + Math.min(0.05 + 0.025 * (getZoom() - 1), 0.18);
}

/**
 * Inicia controles de foco
 */
export function iniciarFoco() {
  const w = document.getElementById('fdw'); w.className = '';
  if (getModosFoco().indexOf('continuous') >= 0) aplicarFoco({ focusMode: 'continuous' }).catch(() => {});
  if (getCapDist() && getModosFoco().indexOf('manual') >= 0) {
    const mn = getCapDist().min > 0 ? getCapDist().min : 0.05;
    const mx = isFinite(getCapDist().max) && getCapDist().max > mn ? getCapDist().max : 100;
    const f = document.getElementById('fdist');
    f.value = 1;
    f.oninput = () => { const d = mn * Math.pow(mx / mn, parseFloat(f.value)); aplicarFoco({ focusMode: 'manual', focusDistance: d }).catch(() => {}); };
    document.getElementById('fauto').onclick = () => { f.value = 1; aplicarFoco({ focusMode: getModosFoco().indexOf('continuous') >= 0 ? 'continuous' : 'single-shot' }).catch(() => {}); };
    w.className = 'v';
  }
}

/**
 * Aplica restricciones de foco
 */
export function aplicarFoco(c) {
  return getPista() ? getPista().applyConstraints({ advanced: [c] }) : Promise.reject(new Error('sin cámara'));
}

/**
 * Anillo visual de foco
 */
export function anilloFoco(x, y) {
  const e = document.getElementById('foco');
  e.style.left = x + 'px'; e.style.top = y + 'px'; e.className = '';
  void e.offsetWidth; e.className = 'v';
}

/**
 * Reinicia la cámara (para iOS/Safari)
 */
export async function reiniciarCamara() {
  if (!getStream() || false /* camBusy */) return;
  getStream().getTracks().forEach(t => t.stop());
  setStream(null); setPista(null);
  await camara(true);
}

/**
 * Enfoque al tocar
 */
export function enfocar(x, y) {
  if (!getPista() && !getStream()) return;
  if (x != null) anilloFoco(x, y);
  if (getModosFoco().length) {
    const cont = getModosFoco().indexOf('continuous') >= 0;
    let c = { focusMode: getModosFoco().indexOf('single-shot') >= 0 ? 'single-shot' : (cont ? 'continuous' : getModosFoco()[0]) };
    if (x != null) {
      const v = document.getElementById('cam');
      const W = innerWidth, H = innerHeight, vw = v.videoWidth, vh = v.videoHeight;
      if (vw) {
        const sCover = Math.max(W / vw, H / vh);
        const sZoom = getCapZoom() ? 1 : getZoom();
        const sStab = getStab() ? getStabEsc() : 1;
        const sTotal = sCover * sZoom * sStab;
        const tx = getStab() ? getStabX() : 0, ty = getStab() ? getStabY() : 0;
        const nx = 0.5 + (x - W / 2 - tx) / (vw * sTotal);
        const ny = 0.5 + (y - H / 2 - ty) / (vh * sTotal);
        c.pointsOfInterest = [{ x: Math.min(1, Math.max(0, nx)), y: Math.min(1, Math.max(0, ny)) }];
      }
    }
    const c2 = { focusMode: c.focusMode };
    aplicarFoco(c).catch(() => aplicarFoco(c2)).catch(() => {});
    clearTimeout(tFoco);
    if (cont) tFoco = setTimeout(() => { aplicarFoco({ focusMode: 'continuous' }).catch(() => {}); }, 1800);
  } else if (x != null && Date.now() - ultRef > 3000) {
    ultRef = Date.now(); reiniciarCamara();
  }
}

/**
 * Estabilizador de cámara
 */
export function estabilizar() {
  if (rafS) return;
  rafS = requestAnimationFrame(() => { rafS = 0; estabilizarYa(); });
}

export function estabilizarYa() {
  if (!getStab() || !document.body.classList.contains('on')) { setStabX(0); setStabY(0); aplicarTransformCam(); return; }
  const f = fEff(getZoom(), getStabEsc());
  const dH = getHdRaw() === null ? 0 : ((getHdRaw() - getHd() + 540) % 360 - 180);
  if (Math.abs(dH) > 8) { /* salto de brújula, ignorar */ }
  const dP = getPitF() - getPit();
  if (Math.abs(dP) > 8) { /* salto de cabeceo, ignorar */ }
  const mx = innerWidth * (getStabEsc() - 1) * 0.42;
  const my = innerHeight * (getStabEsc() - 1) * 0.42;
  setStabX(Math.max(-mx, Math.min(mx, f * Math.PI / 180 * dH)));
  setStabY(Math.max(-my, Math.min(my, f * Math.PI / 180 * dP)));
  aplicarTransformCam();
}

/**
 * Captura la vista actual como JPEG
 */
export function capturarVista() {
  const v = document.getElementById('cam'), W = innerWidth, H = innerHeight;
  if (!v || !v.videoWidth) { avisar('La cámara aún no tiene imagen para capturar.', 3000); return; }
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const vw = v.videoWidth, vh = v.videoHeight;
  const scale = Math.max(W / vw, H / vh);
  const x = (W - vw * scale) / 2, y = (H - vh * scale) / 2;
  const sCam = (getCapZoom() ? 1 : getZoom()) * (getStab() ? getStabEsc() : 1);
  const tx = getStab() ? getStabX() : 0, ty = getStab() ? getStabY() : 0;
  ctx.save();
  ctx.translate(W / 2 + tx, H / 2 + ty);
  ctx.scale(sCam, sCam);
  ctx.translate(-W / 2, -H / 2);
  ctx.drawImage(v, x, y, vw * scale, vh * scale);
  ctx.restore();

  // Silueta
  const s = document.getElementById('sil');
  if (s && s.style.display !== 'none' && s.width && s.height) ctx.drawImage(s, 0, 0, W, H);

  // Etiquetas
  const cont = document.getElementById('etq');
  if (cont) {
    for (const hel of cont.children) {
      if (hel._oc || hel.style.display === 'none' || hel.classList.contains('et')) continue;
      const hr = hel.getBoundingClientRect();
      if (hel.classList.contains('pt')) {
        const pr = hr.width / 2; if (pr < 1) continue;
        ctx.save();
        ctx.beginPath(); ctx.arc(hr.left + pr, hr.top + pr, pr, 0, Math.PI * 2);
        ctx.fillStyle = hel.style.backgroundColor || '#fbbf24'; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = hel.classList.contains('sel') ? 3 : 2; ctx.stroke();
        ctx.restore();
      } else if (hel.classList.contains('pk')) {
        if (hr.width < 2 || hr.height < 2) continue;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(hr.left + hr.width / 2, hr.top);
        ctx.lineTo(hr.left, hr.bottom);
        ctx.lineTo(hr.right, hr.bottom);
        ctx.closePath();
        ctx.fillStyle = hel.classList.contains('sel') ? '#fff' : '#34d399'; ctx.fill();
        ctx.restore();
      }
    }
    const ets = document.querySelectorAll('#etq > .et');
    ets.forEach(el => {
      if (el._oc || el.style.display === 'none') return;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const txt = el.textContent || ''; if (!txt.trim()) return;
      const cs = getComputedStyle(el);
      const cx = r.left + r.width / 2, cy = r.top + r.height;
      const bc = el.style.borderColor || '#fff';
      const bg = el.style.backgroundColor || 'rgba(0,0,0,.82)';
      const rad = Math.min(r.height / 2, 18);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.translate(-r.width / 2, -r.height);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(0, 0, r.width, r.height, rad);
      else ctx.rect(0, 0, r.width, r.height);
      ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 3;
      ctx.fillStyle = bg; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = bc; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = cs.color || '#fff';
      ctx.font = 'bold ' + (cs.fontSize || '15px') + ' system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, r.width / 2, r.height / 2);
      ctx.restore();
    });
  }

  const nom = 'pueblos-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.jpg';
  c.toBlob(blob => {
    if (!blob) { avisar('No se pudo generar la captura.', 3000); return; }
    guardarEnGaleria(blob, nom);
  }, 'image/jpeg', 0.92);
}

/**
 * Guarda en galería (Android app) o descarga (navegador)
 */
export async function guardarEnGaleria(blob, nom) {
  if (window.AndroidApp && typeof AndroidApp.guardarImagen === 'function') {
    try {
      const base64 = await blobABase64(blob);
      if (AndroidApp.guardarImagen(base64, nom) === '1') {
        avisar('📷 Guardada en la galería: ' + nom, 3500);
        recuperarCamara();
        return;
      }
    } catch (e) {}
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.download = nom; a.href = url;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => { URL.revokeObjectURL(url); }, 2000);
  avisar('📷 Captura guardada en Descargas: ' + nom, 3500);
  recuperarCamara();
}

export function recuperarCamara() {
  setTimeout(() => {
    try {
      if (!document.body.classList.contains('on')) return;
      const tr = getStream() && getStream().getVideoTracks && getStream().getVideoTracks()[0];
      if (!tr || tr.readyState === 'ended') { setStream(null); setPista(null); camara(true); }
    } catch (e) {}
  }, 300);
}

function blobABase64(blob) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => { const s = String(fr.result || ''); res(s.slice(s.indexOf(',') + 1)); };
    fr.onerror = rej; fr.readAsDataURL(blob);
  });
}

/**
 * Mantiene pantalla encendida
 */
export async function pantallaEncendida(on) {
  try {
    if (on) { if (navigator.wakeLock && !window.wl) { window.wl = await navigator.wakeLock.request('screen'); window.wl.addEventListener('release', () => { window.wl = null; }); } }
    else if (window.wl) { await window.wl.release(); window.wl = null; }
  } catch (e) {}
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.body.classList.contains('on')) {
      pantallaEncendida(true);
      const tr = getStream() && getStream().getVideoTracks && getStream().getVideoTracks()[0];
      if (tr && tr.readyState === 'ended') { setStream(null); setPista(null); }
      if (!getStream()) camara(true);
    }
  });
}

/**
 * Event listeners para zoom táctil
 */
export function setupZoomTouch() {
  function dist2(t) { const dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
  document.addEventListener('touchstart', e => { if (document.body.classList.contains('on') && e.touches.length === 2) { pz = { d: dist2(e.touches), z: getZoom() }; } }, { passive: true });
  document.addEventListener('touchmove', e => { if (pz && e.touches.length === 2) { e.preventDefault(); aplicarZoom(pz.z * dist2(e.touches) / pz.d); } }, { passive: false });
  document.addEventListener('touchend', e => { if (e.touches.length < 2) { if (pz) pzFin = Date.now(); pz = null; } });
}