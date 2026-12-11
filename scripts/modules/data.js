/* ============================================================
   Datos: catálogos de pueblos y picos, fusión, IndexedDB
   ============================================================ */

import { BD, BDlisto, P, PKALL, pkCentro, pkProx, verPicos, verAldeas, getMIS, getOSMX } from './state.js';
import { R, dst } from './geometry.js';
import { getVERSION_DATOS, getNombreCacheDatos, getClavesDatos, getUrlDatos, getAlTenerBase, setAlTenerBase, getBASE, getBDlisto, setBDlisto, getBD, setBD, getP, setP } from './state.js';
import { baseLista, contarLocalidades, contarPicosBase, actualizarConteos, limpiarDatosViejos, leerDatos, leerCatalogo, parseLineas } from './data-helpers.js';
import { misPueblos } from './places.js';
import { aplicarLugares, mutarLugares, claveLugarUsuario, nuevosLugares, normNombre, agregados, lugaresLegados } from './places.js';
import { leerLista } from './storage.js';
import { bdGet, bdSet, bdDel, bdAll, idb } from './storage.js';

/**
 * Fusiona lista detallada (OSM/local) con base
 */
export function fusionar(det, base) {
  const idx = Object.create(null);
  det.forEach(p => { (idx[p[0]] = idx[p[0]] || []).push(p); });
  return det.concat(base.filter(b => !(idx[b[0]] || []).some(o => Math.abs(o[1] - b[1]) < 0.045 && Math.abs(o[2] - b[2]) < 0.06)));
}

/**
 * Une base local + lugares añadidos
 */
export function unir() {
  return fusionar(misPueblos(), BD || []);
}

/**
 * Aplica base de datos descargada
 */
export function aplicarBD(datos) {
  BD = datos.length ? datos : null;
  BDlisto = false;
  if (BD) { P = unir(); BDlisto = true; }
  actualizarConteos();
  if (getAlTenerBase()) { const f = getAlTenerBase(); setAlTenerBase(null); try { f(); } catch (e) {} }
}

/**
 * Carga catálogo de pueblos (con caché IndexedDB)
 */
export async function cargarCatalogoPueblos() {
  if (BD) return Promise.resolve(true);
  if (getCargaBaseP()) return getCargaBaseP();
  setCargaBaseP((async () => {
    const persistente = await limpiarDatosViejos();
    if (persistente) {
      try {
        const guardados = await bdGet('pueblosParseados');
        if (guardados && guardados.version === getVERSION_DATOS() && guardados.d.length) { aplicarBD(guardados.d); return true; }
      } catch (e) {}
    }
    for (let i = 0; i < 2; i++) {
      try {
        const datos = Object.create(null);
        parseLineas(await leerCatalogo('data/pueblos.js', 'DATOS_PUEBLOS'), datos);
        const arr = Object.values(datos);
        if (!arr.length) throw new Error('Catálogo vacío');
        aplicarBD(arr);
        if (persistente) bdSet('pueblosParseados', { version: getVERSION_DATOS(), d: arr }).catch(() => {});
        return true;
      } catch (e) { if (i === 0 && navigator.onLine !== false) await esperar(2500); else break; }
    }
    textoSiCambio('cnt', 'Catálogo completo no disponible. Puedes reintentar desde Buscar.');
    if (document.getElementById('buscar').style.display === 'flex') {
      setBuscarClave(null);
      llenarBuscarLista(document.getElementById('buscarTexto').value);
      textoSiCambio('buscarEstado', 'Catálogo completo no disponible. Mostramos los lugares de reserva.');
    }
    return false;
  })().finally(() => { setCargaBaseP(null); }));
  return getCargaBaseP();
}

/**
 * Pide más pueblos a OpenStreetMap al alejarte
 */
export async function masPueblos() {
  if (BD) {
    if (!BDlisto) { P = unir(); BDlisto = true; }
    if (cercaBD(getPos().latitude, getPos().longitude) || navigator.onLine === false) { setUltimo({ la: getPos().latitude, lo: getPos().longitude }); return; }
  }
  if (getCargando() || Date.now() - getIntento() < 15000) return;
  setCargando(true); setIntento(Date.now());

  const intentos = [
    ['https://overpass.private.coffee/api/interpreter', 80000, 'city|town|village|hamlet'],
    ['https://overpass-api.de/api/interpreter', 30000, 'city|town|village']
  ];
  let ok = false;
  const consulta = { la: getPos().latitude, lo: getPos().longitude };
  for (let t = 0; t < intentos.length && !ok; t++) {
    try {
      const q = '[out:json][timeout:30];(node["place"~"' + intentos[t][2] + '"]["name"](around:' + intentos[t][1] + ',' + consulta.la + ',' + consulta.lo + ');' + (t < 2 ? 'node["place"="isolated_dwelling"]["name"](around:20000,' + consulta.la + ',' + consulta.lo + ');' : '') + ');out;';
      const j = await fetchT(intentos[t][0], { method: 'POST', body: new URLSearchParams({ data: q }) }, 40000, r => r.json());
      if (!getPos() || dst(consulta.la, consulta.lo, getPos().latitude, getPos().longitude) > 30) break;
      if (!Array.isArray(j.elements) || !j.elements.length || j.remark) throw new Error('Overpass no devolvió localidades válidas');
      setUltimo(consulta);
      P = fusionar(j.elements.filter(e => e.tags && e.tags.name).map(e => [e.tags.name, e.lat, e.lon, e.tags.place]), unir());
      ok = true;
    } catch (e) {}
  }
  document.getElementById('info').textContent = ok ? 'Datos: ' + P.length + ' localidades cargadas (OpenStreetMap' + (BD ? ' + base local' : '') + ')' : BD ? 'Fuera de la base incluida y sin respuesta de OpenStreetMap: solo uso los pueblos que ya tengo.' : 'Datos: solo ' + P.length + ' localidades de la lista básica (no se pudo usar OpenStreetMap)';
  setCargando(false);
}

function cercaBD(la, lo) {
  let n = 0, dLa = 20 / 111, dLo = 20 / (111 * Math.max(0.2, Math.cos(la * R)));
  for (let i = 0; i < BD.length; i++) {
    const p = BD[i];
    if (Math.abs(p[1] - la) < dLa && Math.abs(p[2] - lo) < dLo && dst(la, lo, p[1], p[2]) <= 20 && ++n >= 3) return true;
  }
  return false;
}

// Re-exports para compatibilidad
export { misPueblos, lugaresLegados, aplicarLugares, mutarLugares, claveLugarUsuario, nuevosLugares, normNombre, agregados, leerLista, baseLista, contarLocalidades, contarPicosBase, actualizarConteos, limpiarDatosViejos, leerDatos, leerCatalogo, parseLineas };

/**
 * Picos de la base local cerca de un punto
 */
export function picosCerca(la, lo, km) {
  const todos = basePicosTodos();
  const dLa = km / 111, dLo = km / (111 * Math.max(0.2, Math.cos(la * R))), out = [];
  for (let i = 0; i < todos.length; i++) {
    const k = todos[i];
    if (Math.abs(k[1] - la) < dLa && Math.abs(k[2] - lo) < dLo && dst(la, lo, k[1], k[2]) <= km) out.push(k);
  }
  return out;
}

// Función para obtener todos los picos de la base local
export function basePicosTodos() {
  if (!PKALL) {
    try {
      if (window.DATOS_PICOS) {
        PKALL = parsePicos(window.DATOS_PICOS);
        window.DATOS_PICOS = null;
      }
    } catch (e) {}
  }
  return PKALL || [];
}

// Carga la base de picos en segundo plano (no bloquea la interfaz)
export async function cargarPicosBase() {
  if (PKALL) return Promise.resolve();
  if (pkBaseP) return pkBaseP;
  pkBaseErr = false;
  pkBaseP = leerCatalogo("data/picos.js", "DATOS_PICOS").then(function(txt) {
    var datos = parsePicos(txt);
    if (!datos.length) throw new Error("Catálogo de cumbres vacío");
    PKALL = datos;
    actualizarConteos();
  }).catch(function() {
    pkBaseErr = true;
    actualizarConteos();
  }).finally(function() { pkBaseP = null; });
  return pkBaseP;
}