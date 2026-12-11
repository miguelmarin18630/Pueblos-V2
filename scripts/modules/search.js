/* ============================================================
   Búsqueda por nombre: pueblos, picos, filtros
   ============================================================ */

import { R, envolver, brg, dst, normNombre, rotular, fmtKm, DS, nJ, ek, colorDe, TIPO_ETQ, COLPK } from './geometry.js';
import { elevLocal, horRayos, horClave, horizonteH0, rayoHorizonte, buscarVisible, panVis, pan } from './relief.js';
import { PK, PKALL, verPicos, verAldeas, usarRelieve, BUSCAR_KM, alcance, pos, BD, BASE, P, getMIS, getOSMX, buscarModoUbic, buscarModoOrigen, buscarOrigen } from './state.js';
import { cargarPicosBase, basePicosTodos, picosCerca } from './data.js';
import { crearCuadricula, consultarCuadricula } from './geometry.js';

// Índices espaciales para búsqueda rápida
let busGrid = null, busGridFirma = null, busGridPueblos = null, busGridBD = null;
let pkGrid = null, pkGridDatos = null;
let buscarClave = null, buscarParametros = null;
const busquedasPorNombre = {};
const visBusc = {};

/**
 * Índice de búsqueda para pueblos (cuadrícula 0.1°)
 */
export function indiceBusqueda() {
  if (busGrid && busGridFirma === P && busGridBD === BD) return busGrid;
  busGridFirma = P; busGridBD = BD;
  busGridPueblos = todasLasPueblos().filter(p => p[3] && p[3] !== 'peak');
  busGrid = crearCuadricula(busGridPueblos);
  return busGrid;
}

export function todasLasPueblos() {
  const v = (P || []).slice(), m = {};
  v.forEach(p => { m[p[0] + '|' + p[1].toFixed(4) + '|' + p[2].toFixed(4)] = 1; });
  (BD || []).forEach(p => { const k = p[0] + '|' + p[1].toFixed(4) + '|' + p[2].toFixed(4); if (!m[k]) { m[k] = 1; v.push(p); } });
  return v;
}

export function pueblosCerca(la, lo, km) {
  return consultarCuadricula(indiceBusqueda(), la, lo, km / 110, km / (110 * Math.max(0.01, Math.cos(la * R))));
}

export function indicePicos() {
  const datos = basePicosTodos();
  if (pkGridDatos !== datos) { pkGridDatos = datos; pkGrid = crearCuadricula(datos); }
  return pkGrid;
}

export function picosBaseCerca(la, lo, km) {
  return consultarCuadricula(indicePicos(), la, lo, km / 110, km / (110 * Math.max(0.01, Math.cos(la * R))));
}

/**
 * Referencia de ubicación para búsqueda
 */
export function referenciaBuscar() {
  if (buscarModoUbic || buscarModoOrigen) return null;
  if (buscarOrigen) return buscarOrigen;
  if (document.body.classList.contains('on') && pos) return pos;
  return null;
}

/**
 * Horizonte para búsqueda (rayos de 2.5°)
 */
function horizonteH0Search(P0) {
  const g = elevLocal(P0.latitude, P0.longitude);
  if (g === null) return null;
  const gps = (pos && P0 === pos) ? pos.altitude : null;
  return (typeof gps === 'number' && gps > g + 150) ? gps : g + 2;
}

function rayoHorizonteSearch(k, P0) {
  const hc = P0.latitude.toFixed(4) + ',' + P0.longitude.toFixed(4) + '|' + BUSCAR_KM;
  if (hc !== horClave) { horRayos = {}; horClave = hc; }
  if (horRayos[k]) return horRayos[k];
  const H0 = horizonteH0Search(P0);
  if (H0 === null) return null;
  const az = k * 2.5, n = nJ(BUSCAR_KM), fila = [], m = -9;
  for (let i = 0; i < n; i++) {
    const d = DS[i];
    const v = elevLocal(P0.latitude + d * Math.cos(az * R) / 111.32, P0.longitude + d * Math.sin(az * R) / (111.32 * Math.cos(P0.latitude * R)));
    if (v === null) return null;
    const ang = Math.atan2(v - H0 - Math.pow(d * 1000, 2) * CURVATURA, d * 1000);
    if (ang > m) m = ang;
    fila.push(m);
  }
  horRayos[k] = fila;
  return fila;
}

/**
 * Comprueba visibilidad de un lugar desde P0 para la búsqueda
 */
export function buscarVisibleSearch(P0, p) {
  if (!usarRelieve || !P0 || !(p.k > 0.4)) return true;
  if (!DEMLOC) {
    const cv = pos ? cacheV[clave(p)] : undefined;
    return cv !== false;
  }
  const kc = P0.latitude.toFixed(4) + ',' + P0.longitude.toFixed(4) + '>' + p.la.toFixed(4) + ',' + p.lo.toFixed(4) + (typeof p.e === 'number' ? '^' + Math.round(p.e) : '');
  if (visBusc[kc] !== undefined) return visBusc[kc];
  if (Object.keys(visBusc).length > 20000) { for (const k in visBusc) { delete visBusc[k]; break; } }
  const j = nJ(p.k) - 1;
  if (j < 0) { visBusc[kc] = true; return true; }
  if (j >= DS.length) j = DS.length - 1;
  const f = brg(P0.latitude, P0.longitude, p.la, p.lo) / 2.5;
  const i = Math.floor(f) % 144, i2 = (i + 1) % 144, t = f - Math.floor(f);
  const A = rayoHorizonteSearch(i, P0), B = rayoHorizonteSearch(i2, P0), H0 = horizonteH0Search(P0);
  if (!A || !B || H0 === null) { visBusc[kc] = true; return true; }
  const e = (typeof p.e === 'number' && p.e > 0) ? p.e : elevLocal(p.la, p.lo);
  if (e === null) { visBusc[kc] = true; return true; }
  const D = p.k * 1000, occ = A[j] * (1 - t) + B[j] * t;
  const r = Math.atan2(e + 10 - H0 - D * D * CURVATURA, D) >= occ - 0.004;
  visBusc[kc] = r;
  return r;
}

/**
 * Filtra array por nombre (con caché)
 */
export function filtrarNombres(datos, filtro, catalogo) {
  if (!filtro) return datos;
  const anterior = busquedasPorNombre[catalogo];
  const candidatos = anterior && anterior.datos === datos && filtro.startsWith(anterior.filtro) ? anterior.resultados : datos;
  const f = normNombre(filtro);
  const resultados = candidatos.filter(p => normNombre(p[0]).includes(f));
  busquedasPorNombre[catalogo] = { datos, filtro, resultados };
  return resultados;
}

/**
 * Llena la lista de resultados de búsqueda
 */
export function llenarBuscarLista(filtro, estadoBuscar, buscarSel, buscarTapPend, actualizarReferencia) {
  const sel = document.getElementById('buscarLista');
  if (!sel) return;
  const tipos = document.getElementById('buscarTipo').value;
  if (buscarModoUbic || buscarModoOrigen) tipos = 'pueblo';

  const f = normNombre(filtro);
  const P0 = referenciaBuscar();

  const parametros = [f, tipos, (buscarModoUbic || buscarModoOrigen) ? 'ubic' : '', P0 ? P0.latitude.toFixed(4) + ',' + P0.longitude.toFixed(4) : ''].join('|');
  const clave = [parametros, (BD && BD.length) ? '1' : '0', PKALL ? PKALL.length : 0, (usarRelieve && !buscarModoUbic) ? (window.DEMLOC ? 'R2' : 'R1') : 'R0'].join('|');

  if (clave === buscarClave) return;
  const mismaBusqueda = parametros === buscarParametros;
  const seleccion = mismaBusqueda && buscarSel ? JSON.stringify(buscarSel) : null;
  const foco = document.activeElement, referenciaFoco = mismaBusqueda && foco && sel.contains(foco) ? foco.getAttribute('data-v') : null;
  const detalleAbierto = seleccion && !document.getElementById('buscarDetalle').hidden;

  buscarClave = clave;
  buscarParametros = parametros;

  if (!seleccion) {
    document.getElementById('buscarIr').disabled = true;
    document.getElementById('buscarVisor').disabled = true;
    document.getElementById('buscarDetalle').hidden = true;
  }

  if (!f && !P0) {
    sel.innerHTML = '';
    const vacio = document.createElement('p');
    vacio.className = 'nada';
    vacio.textContent = buscarModoUbic || buscarModoOrigen ? 'Escribe el nombre del pueblo.' : 'Escribe un nombre para buscar en toda España.';
    sel.appendChild(vacio);
    estadoBuscar('');
    return;
  }

  // Sugerencias cercanas si hay posición pero no filtro
  if (!f && P0 && !buscarModoUbic && !buscarModoOrigen) {
    sel.innerHTML = '';
    const sugerencias = pueblosCerca(P0.latitude, P0.longitude, 25).slice(0, 10);
    if (sugerencias.length) {
      const titulo = document.createElement('p');
      titulo.className = 'nada';
      titulo.textContent = 'Pueblos cercanos (toca para ir):';
      sel.appendChild(titulo);
      sugerencias.forEach(p => {
        const o = document.createElement('button');
        o.type = 'button'; o.className = 'irb'; o.setAttribute('aria-pressed', 'false');
        const datos = JSON.stringify({ n: p[0], la: p[1], lo: p[2], t: p[3] });
        o.setAttribute('data-v', datos);
        const km = dst(P0.latitude, P0.longitude, p[1], p[2]);
        o.textContent = '● ' + p[0] + ' · ' + (km < 10 ? km.toFixed(1) : Math.round(km)) + ' km';
        const tipo = document.createElement('small');
        tipo.textContent = TIPO_ETQ[p[3]] || 'Localidad';
        o.appendChild(tipo);
        sel.appendChild(o);
      });
      estadoBuscar('Escribe para buscar o toca un pueblo cercano.');
      return;
    }
  }

  sel.innerHTML = '';
  const lista = [];

  // Pueblos
  let candidatos = P0 ? pueblosCerca(P0.latitude, P0.longitude, BUSCAR_KM) : (indiceBusqueda(), busGridPueblos);
  candidatos = filtrarNombres(candidatos, f, 'pueblos');
  for (let i = 0; i < candidatos.length; i++) {
    const p = candidatos[i];
    lista.push({ n: p[0], la: p[1], lo: p[2], t: p[3], k: P0 ? dst(P0.latitude, P0.longitude, p[1], p[2]) : 0 });
  }
  (MIS || []).forEach(p => { if (!p.pk && (tipos === 'todos' || tipos === 'pueblo') && (!f || normNombre(p.n).indexOf(f) >= 0)) lista.push({ n: p.n, la: p.la, lo: p.lo, t: p.t || 'hamlet', k: P0 ? dst(P0.latitude, P0.longitude, p.la, p.lo) : 0 }); });
  (OSMX || []).forEach(p => { if (!p.pk && (tipos === 'todos' || tipos === 'pueblo') && (!f || normNombre(p.n).indexOf(f) >= 0)) lista.push({ n: p.n, la: p.la, lo: p.lo, t: p.t || 'hamlet', k: P0 ? dst(P0.latitude, P0.longitude, p.la, p.lo) : 0 }); });

  // Picos
  if ((tipos === 'todos' || tipos === 'pico') && !buscarModoUbic && !buscarModoOrigen) {
    if (f && !PKALL && !pkBaseP && !pkBaseErr) cargarPicosBase().then(() => { if (PKALL && document.getElementById('buscar').style.display === 'flex') llenarBuscarLista(document.getElementById('buscarTexto').value, estadoBuscar, buscarSel, buscarTapPend, actualizarReferencia); });
    (PK || []).forEach(p => { if (p && (!f || normNombre(p.n).indexOf(f) >= 0)) lista.push({ n: p.n, la: p.la, lo: p.lo, t: 'pico', k: P0 ? dst(P0.latitude, P0.longitude, p.la, p.lo) : 0, e: p.e }); });
    const pkC = P0 ? picosBaseCerca(P0.latitude, P0.longitude, BUSCAR_KM) : basePicosTodos();
    const pkFiltrados = filtrarNombres(pkC, f, 'picos');
    for (let pi = 0; pi < pkFiltrados.length; pi++) {
      const pp = pkFiltrados[pi];
      lista.push({ n: pp[0], la: pp[1], lo: pp[2], t: 'pico', k: P0 ? dst(P0.latitude, P0.longitude, pp[1], pp[2]) : 0, e: pp[3] });
    }
    (BASE || []).forEach(p => { if (p[3] === 'peak' && (!f || normNombre(p[0]).indexOf(f) >= 0)) lista.push({ n: p[0], la: p[1], lo: p[2], t: 'pico', k: P0 ? dst(P0.latitude, P0.longitude, p[1], p[2]) : 0, e: p[4] || 0 }); });
    misPicos().forEach(p => { if (!f || normNombre(p[0]).indexOf(f) >= 0) lista.push({ n: p[0], la: p[1], lo: p[2], t: 'pico', k: P0 ? dst(P0.latitude, P0.longitude, p[1], p[2]) : 0, e: p[3] }); });
  }

  // Quitar duplicados
  const vistos = {}, limpio = [];
  lista.forEach(p => { const k = normNombre(p.n) + '|' + p.la.toFixed(3) + '|' + p.lo.toFixed(3); if (!vistos[k]) { vistos[k] = 1; limpio.push(p); } });
  lista = limpio;

  // Filtrar por distancia y ordenar
  if (P0) lista = lista.filter(p => p.k <= BUSCAR_KM);
  if (f) lista.forEach(p => { const nombre = normNombre(p.n); p.orden = nombre === f ? 0 : nombre.startsWith(f) ? 1 : 2; });
  lista.sort((a, b) => ((a.orden || 0) - (b.orden || 0)) || (P0 ? a.k - b.k : a.n.localeCompare(b.n, 'es')));

  // Límite de resultados y filtro por relieve
  const totalRes = lista.length, MAXRES = buscarModoUbic ? 200 : 40;
  let ocultos = 0, hayMas = false;
  if (P0 && usarRelieve && document.body.classList.contains('on') && !buscarModoUbic && !buscarModoOrigen) {
    const visibles = [];
    for (let iv = 0; iv < lista.length; iv++) {
      if (!buscarVisibleSearch(P0, lista[iv])) { ocultos++; continue; }
      if (visibles.length >= MAXRES) { hayMas = true; break; }
      visibles.push(lista[iv]);
    }
    lista = visibles; totalRes = hayMas ? lista.length + 1 : lista.length;
  } else if (lista.length > MAXRES) { lista = lista.slice(0, MAXRES); }

  let mostrados = 0, seleccionNueva = null, focoNuevo = null;
  lista.forEach(p => {
    const o = document.createElement('button');
    o.type = 'button'; o.className = 'irb'; o.setAttribute('aria-pressed', 'false');
    const datos = JSON.stringify({ n: p.n, la: p.la, lo: p.lo, t: p.t });
    o.setAttribute('data-v', datos);
    if (datos === seleccion) seleccionNueva = o;
    if (datos === referenciaFoco) focoNuevo = o;
    const lbl = (p.t === 'pico' ? '▲ ' : '● ') + p.n;
    if (p.k > 0) lbl += ' · ' + (p.k < 10 ? p.k.toFixed(1) : Math.round(p.k)) + ' km';
    o.textContent = lbl;
    if (!buscarModoUbic && !buscarModoOrigen) {
      const tipo = document.createElement('small');
      tipo.textContent = p.t === 'pico' ? 'Cumbre' : TIPO_ETQ[p.t] || 'Localidad';
      o.appendChild(tipo);
    }
    sel.appendChild(o);
    mostrados++;
  });

  if (!mostrados) {
    const e = document.createElement('p');
    e.className = 'nada';
    e.textContent = !BD || !BD.length ? 'Cargando la base de pueblos…' : f ? 'No hay coincidencias con «' + filtro + '»' : 'Escribe un nombre para buscar';
    sel.appendChild(e);
  }

  const est = document.getElementById('buscarEstado');
  if (est) {
    if (buscarModoUbic || buscarModoOrigen) est.textContent = f ? (mostrados + ' resultado' + (mostrados !== 1 ? 's' : '') + ' · toca el tuyo para entrar') : 'Escribe el nombre de tu pueblo y tócalo en la lista.';
    else if (!BD || !BD.length) est.textContent = 'Cargando la base de pueblos… (la primera vez tarda unos segundos)';
    else if (P0) {
      const relTxt = usarRelieve && document.body.classList.contains('on') ? (ocultos ? ' · ' + ocultos + ' tapado' + (ocultos !== 1 ? 's' : '') + ' por montañas, no se muestran' + (window.DEMLOC ? '' : ' (aún sin el relieve completo)') : (window.DEMLOC ? ' · relieve comprobado' : ' · cargando el relieve…')) : '';
      est.textContent = (hayMas ? 'Los ' + mostrados + ' más cercanos que se ven · escribe para afinar' : (!usarRelieve && totalRes > mostrados) ? 'Los ' + mostrados + ' más cercanos de ' + totalRes + ' · escribe para afinar' : mostrados + ' resultado' + (mostrados !== 1 ? 's' : '')) + ' (a menos de ' + BUSCAR_KM + ' km)' + relTxt;
    } else est.textContent = (totalRes > mostrados ? 'Los ' + mostrados + ' primeros de ' + totalRes + ' · escribe para afinar' : mostrados + ' resultado' + (mostrados !== 1 ? 's' : '')) + ' (sin ubicación: no se filtra por distancia)';
  }

  if (seleccionNueva) { elegirBotonBuscar(seleccionNueva, buscarSel, buscarTapPend, estadoBuscar); if (detalleAbierto) document.getElementById('buscarIr').onclick(); }
  else if (seleccion) { document.getElementById('buscarIr').disabled = true; document.getElementById('buscarVisor').disabled = true; document.getElementById('buscarDetalle').hidden = true; }
  if (focoNuevo) focoNuevo.focus({ preventScroll: true });
  else if (document.getElementById('buscar').style.display === 'flex' && !document.getElementById('buscar').contains(document.activeElement)) document.getElementById('buscarTexto').focus({ preventScroll: true });
}

export function elegirBotonBuscar(b, buscarSel, buscarTapPend, estadoBuscar) {
  if (!b) return;
  try { buscarSel = JSON.parse(b.getAttribute('data-v')); } catch (e) { buscarSel = null; }
  if (buscarModoUbic) {
    if (!buscarSel) return;
    if (buscarSel.t === 'pico') { estadoBuscar('Ese es un pico: elige un pueblo.'); return; }
    usarPuebloComoUbic(buscarSel);
    return;
  }
  if (!buscarSel) return;
  if (buscarModoOrigen) {
    buscarOrigen = { latitude: buscarSel.la, longitude: buscarSel.lo, altitude: null, nombre: buscarSel.n, fuente: 'manual' };
    volverDelOrigen(); return;
  }
  document.getElementById('buscarLista').querySelectorAll('.irb').forEach(item => item.setAttribute('aria-pressed', String(item === b)));
  document.getElementById('buscarIr').disabled = false;
  document.getElementById('buscarVisor').disabled = false;
  estadoBuscar('Seleccionado: ' + buscarSel.n);
  document.getElementById('buscarDetalle').hidden = true;
}

// Funciones auxiliares que deben venir del estado principal
function clave(p) { return p.n + '|' + p.la.toFixed(3) + '|' + p.lo.toFixed(3) + '|' + Math.round((pos && pos.latitude) / 0.01) + ',' + Math.round((pos && pos.longitude) / 0.01) + '|' + Math.round((pos && pos.altitude || 0) / 300); }
function misPicos() { return (MIS || []).concat(OSMX || []).filter(m => m.pk && isFinite(m.e) && m.e > 0).map(m => [m.n, m.la, m.lo, m.e]); }
function usarPuebloComoUbic(o) { /* implementación en state.js */ }
function volverDelOrigen() { /* implementación en state.js */ }

export function getBuscarClave() { return buscarClave; }
export function setBuscarClave(v) { buscarClave = v; }
export function getBuscarParametros() { return buscarParametros; }
export function setBuscarParametros(v) { buscarParametros = v; }

/**
 * Cierra el panel de búsqueda
 */
export function cerrarBuscador() {
  const buscar = document.getElementById('buscar');
  if (buscar) buscar.style.display = 'none';
}

/**
 * Abre el panel de búsqueda
 */
export function abrirBuscador() {
  const buscar = document.getElementById('buscar');
  if (buscar) {
    buscar.style.display = 'flex';
    const input = document.getElementById('buscarTexto');
    if (input) input.focus({ preventScroll: true });
  }
}

/**
 * Inicializa manejadores de botones de búsqueda
 */
export function initBuscarHandlers() {
  const btn = document.getElementById('buscarPortada');
  if (btn) btn.onclick = abrirBuscador;
  const btn2 = document.getElementById('buscar2');
  if (btn2) btn2.onclick = abrirBuscador;
  const cerrar = document.getElementById('buscarCerrar');
  if (cerrar) cerrar.onclick = cerrarBuscador;
}