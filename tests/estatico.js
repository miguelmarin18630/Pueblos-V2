#!/usr/bin/env node
/* Comprobaciones estáticas de la aplicación modular.
   No extrae ni evalúa fragmentos: lee los módulos reales y sólo importa los
   módulos sin dependencias del DOM para comprobar su contrato exportado. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Geometry from '../scripts/modules/geometry.js';
import * as Compass from '../scripts/modules/compass.js';
import * as Calibration from '../scripts/modules/calibration.js';
import * as Declination from '../scripts/modules/declination.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fallos = [];
const ok = (msg) => console.log('  OK   ' + msg);
const mal = (msg) => { console.log('  FALLO ' + msg); fallos.push(msg); };
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');
const existe = (rel) => fs.existsSync(path.join(raiz, rel));
const comprueba = (condicion, texto) => condicion ? ok(texto) : mal(texto);
const modulos = Object.fromEntries(fs.readdirSync(path.join(raiz, 'scripts/modules'))
  .filter((f) => f.endsWith('.js')).map((f) => [f, leer('scripts/modules/' + f)]));

// ---------- archivos públicos, referencias y datos ----------
console.log('\nmanifest.json');
const man = JSON.parse(leer('manifest.json'));
for (const campo of ['name', 'short_name', 'start_url', 'scope', 'display', 'theme_color']) {
  comprueba(Boolean(man[campo]), 'campo ' + campo + ' = ' + man[campo]);
}
const iconos = (man.icons || []).concat(man.screenshots || []);
comprueba(iconos.length > 0, 'iconos y capturas declarados');
for (const i of iconos) comprueba(existe(i.src), 'recurso ' + i.src);
comprueba((man.icons || []).some((i) => i.purpose === 'maskable'), 'icono maskable');

console.log('\nindex.html');
const html = leer('index.html');
const refs = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map((m) => m[1])
  .filter((r) => !r.startsWith('http') && !r.startsWith('//'));
for (const r of refs) comprueba(existe(r.split(/[?#]/)[0]), 'referencia ' + r);
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const duplicados = [...new Set(ids.filter((v, i) => ids.indexOf(v) !== i))];
comprueba(!duplicados.length, ids.length + ' ids, sin duplicados');
comprueba(!/<style[^>]*>[\s\S]{200,}/.test(html), 'sin CSS en línea');
const htmlParaScript = html.replace(/<script>[\s\S]*?<\/script>/gi, '');
comprueba(!/<script(?![^>]*\bsrc=)[^>]*>[\s\S]{200,}/i.test(htmlParaScript), 'sin JavaScript en línea salvo el arranque');
comprueba(/og:image" content="([^"]+)"/.test(html), 'og:image presente');
comprueba(/rel="canonical"/.test(html), 'canonical presente');

console.log('\nsw.js');
const sw = leer('sw.js');
const version = /VERSION = '([^']+)'/.exec(sw);
comprueba(Boolean(version), 'VERSION = ' + (version && version[1]));
const core = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
for (const r of core) comprueba(existe(r.split(/[?#]/)[0]), 'CORE ' + r);
comprueba(/CACHE_DATOS/.test(sw) && !sw.includes('getRegistrations()'), 'la migración conserva otras aplicaciones');

console.log('\ndatos');
for (const [archivo, variable, minimo] of [
  ['data/pueblos.js', 'DATOS_PUEBLOS', 80000],
  ['data/picos.js', 'DATOS_PICOS', 30000],
]) {
  const w = {};
  new Function('window', leer(archivo))(w);
  const lineas = typeof w[variable] === 'string' ? w[variable].split('\n') : [];
  const malas = lineas.filter((l) => {
    const c = l.split('|');
    return c.length < 4 || !isFinite(parseFloat(c[0])) || !isFinite(parseFloat(c[1]));
  }).length;
  comprueba(lineas.length >= minimo, archivo + ': ' + lineas.length + ' entradas');
  comprueba(!malas, archivo + ': formato lat|lon|nombre|tipo');
}
comprueba(existe('data/LICENCIA-DATOS.md'), 'licencia de datos incluida');

// ---------- arquitectura modular ----------
console.log('\narquitectura modular');
const appSrc = leer('scripts/app.js');
comprueba(/type="module"/.test(html) || html.includes('scripts/app.js'), 'el HTML carga el punto de entrada');
for (const modulo of ['geometry.js', 'storage.js', 'compass.js', 'calibration.js', 'relief.js',
  'network.js', 'labels.js', 'search.js', 'peaks.js', 'navigation.js', 'camera.js',
  'ui-helpers.js', 'camera-helpers.js', 'state.js', 'declination.js', 'data.js', 'places.js',
  'android-helpers.js']) {
  comprueba(Boolean(modulos[modulo]), 'módulo ' + modulo);
  if (modulos[modulo]) comprueba(appSrc.includes("from './modules/" + modulo + "'"), 'app.js importa ' + modulo);
}
comprueba(!/(?:^|\n)\s*function\s+(?:panVis|picoMira|calAndar|wmmDecl)\s*\(/.test(appSrc), 'las funciones del motor no se duplican en app.js');
comprueba(typeof Geometry.brg === 'function' && typeof Geometry.dst === 'function', 'geometría importable desde geometry.js');
comprueba(typeof Geometry.radPueblo === 'function' && typeof Geometry.rotular === 'function', 'radios y rótulos importables desde geometry.js');
comprueba(typeof Compass.setH === 'function' && typeof Compass.setPit === 'function', 'filtros importables desde compass.js');
comprueba(typeof Calibration.calAndar === 'function' && typeof Calibration.offPara === 'function', 'calibración importable desde calibration.js');
comprueba(typeof Declination.wmmDecl === 'function', 'WMM2025 importable desde declination.js');

// ---------- controles y salidas de emergencia ----------
console.log('\ncontroles y ubicación');
for (const id of ['ubicaReintentar', 'ubicaRecargar', 'ubicaAjustes', 'ubicaUltima', 'ubicaPueblo', 'ubicaCerrar',
  'picosb', 'soloPueblos', 'conAldeas', 'borrarUbicacion', 'aborrarmis', 'camReintentar', 'camAbrirChrome',
  'a2hs', 'a2hsX', 'a2hsPasos', 'a2hsMenu', 'a2hsOk', 'a2hsNo', 'a2hsBtn', 'caldecl', 'cm5', 'calv5', 'fovr']) {
  comprueba(new RegExp('id="' + id + '"').test(html), '#' + id + ' en index.html');
}
comprueba(typeof modulos['storage.js'] !== 'undefined' && /export function (guardarPosUbic|posGuardada)/.test(modulos['storage.js']), 'última ubicación disponible en storage.js');
comprueba(/export function posGuardada/.test(modulos['storage.js']) && /export function guardarPosUbic/.test(modulos['storage.js']), 'guardar y recuperar la última ubicación');
comprueba(/removeItem\(["']ubiUltima["']\)/.test(modulos['storage.js']) || /borrarLocal\(["']ubiUltima["']\)/.test(modulos['ui.js'] || ''), 'se puede borrar la ubicación guardada');
comprueba(/export function fijarPicos/.test(modulos['peaks.js']), 'fijarPicos coordina el modo Picos');
comprueba(/export function filtroSegunTipo/.test(modulos['peaks.js']) && /hamlet/.test(modulos['peaks.js']), 'filtroSegunTipo reconoce aldeas');
comprueba(/s\.disabled\s*=\s*false/.test(modulos['peaks.js']) && /c\.disabled\s*=\s*false/.test(modulos['peaks.js']), 'los filtros de pueblo no se deshabilitan');
comprueba(/export function referenciaBuscar/.test(modulos['search.js']), 'la búsqueda tiene referencia de origen');
comprueba(/buscarClave/.test(modulos['search.js']) && /buscarParametros/.test(modulos['search.js']), 'la lista evita repintados innecesarios');
comprueba(/buscarModoUbic/.test(modulos['search.js']) && /buscarModoOrigen/.test(modulos['search.js']), 'modo ubicación y origen en la búsqueda');

// ---------- calibración, relieve, etiquetas y cámara ----------
console.log('\nmotor');
comprueba(/export function llenarCal/.test(modulos['calibration.js']) && /p\.k\s*<\s*25/.test(modulos['calibration.js']), 'calibración con lugares hasta 25 km');
comprueba(/\.slice\(0,\s*120\)/.test(modulos['calibration.js']), 'la lista de calibración conserva hasta 120 lugares');
comprueba(/Math\.abs\(o\)\s*>\s*18/.test(modulos['calibration.js']) && /calPend/.test(modulos['calibration.js']), 'aviso de corrección mayor de 18°');
comprueba(/export function offPara/.test(modulos['calibration.js']) && /export function (aplicarVivo|confirmarVivo)/.test(modulos['calibration.js']), 'calibración global, por sectores y en vivo');
comprueba(/export function rumboC/.test(modulos['navigation.js']) && /declinacion\(\)/.test(modulos['navigation.js']), 'rumboC aplica la declinación');
comprueba(/export function migrarDecl/.test(modulos['declination.js']) && /localStorage\.getItem\(["']decl2025["']\)/.test(modulos['declination.js']), 'migración única de calibraciones antiguas');

comprueba(/export function buscarVisible/.test(modulos['relief.js']), 'visibilidad por relieve en la búsqueda');
comprueba(/export function rayoHorizonte/.test(modulos['relief.js']) && /const az = k \* 2\.5/.test(modulos['relief.js']), 'horizonte por rayos de 2,5°');
comprueba(/export function horizonteH0/.test(modulos['relief.js']) && /gps\s*>\s*g\s*\+\s*150/.test(modulos['relief.js']), 'altura del observador coherente');
comprueba(/export function panVis/.test(modulos['relief.js']) && /typeof p\.e === 'number'/.test(modulos['relief.js']), 'panVis usa la altura incluida en los picos');
comprueba(/!buscarVisibleSearch\(P0, lista\[iv\]\)/.test(modulos['search.js']), 'la lista filtra lugares tapados');
comprueba(/data\/relieve\.bin/.test(modulos['relief.js']) && /export function elevLocal/.test(modulos['relief.js']), 'el motor usa el relieve local');
comprueba(/DEMLOC \? 1e9/.test(modulos['relief.js']), 'el archivo local no consume cupo de Open-Meteo');
comprueba(/export async function altitudes/.test(modulos['relief.js']) && /elevLocal\(Number/.test(modulos['relief.js']), 'altitudes lee el archivo antes que la red');
comprueba(/panGen\+\+/.test(modulos['relief.js']) && /gen !== panGen/.test(modulos['relief.js']), 'un panorama antiguo no pisa al nuevo');
comprueba(/data\/relieve\.bin/.test(sw), 'el service worker guarda el relieve');

comprueba(/out\.push\(\{ k: 'ln', x: Math\.round\(lx\)/.test(modulos['labels.js']), 'línea de unión de pueblos');
comprueba(/out\.push\(\{ k: 'ln', x: Math\.round\(lpx\)/.test(modulos['labels.js']), 'línea de unión de picos');
comprueba(/etqNivel\[id\]/.test(modulos['labels.js']), 'las etiquetas recuerdan su nivel');
comprueba(/c: y2 - 34, d: y2/.test(modulos['labels.js']), 'la reserva vertical cubre los 33 px');
comprueba(/radPueblo\(t, dk\)/.test(modulos['labels.js']) && /Math\.abs\(d\) - rad > med/.test(modulos['labels.js']), 'radio aparente de pueblos grandes');
comprueba(/rotular\(q\.n/.test(modulos['labels.js']) && /rotular\(m\.n/.test(modulos['labels.js']), 'nombres largos acortados');
comprueba(/export function stabEscala/.test(modulos['camera.js']) && /export function estabilizarYa/.test(modulos['camera.js']), 'estabilizador con sobreencuadre');
comprueba(/Math\.abs\(dH\) > 8/.test(modulos['camera.js']) && /Math\.abs\(dP\) > 8/.test(modulos['camera.js']), 'se ignoran saltos de sensores');
comprueba(/Math\.max\(-mx, Math\.min\(mx/.test(modulos['camera.js']) && /Math\.max\(-my, Math\.min\(my/.test(modulos['camera.js']), 'estabilizador limitado al sobreencuadre');
comprueba(/visibilitychange/.test(modulos['camera.js']) && /camara\(true\)/.test(modulos['camera.js']), 'la cámara se reintenta al volver');
comprueba(/AndroidApp\.guardarImagen/.test(modulos['camera.js']) && /'image\/jpeg', 0\.92/.test(modulos['camera.js']), 'captura JPEG con puente Android y descarga web');

// ---------- CSS y accesibilidad estructural ----------
console.log('\ninterfaz');
const css = leer('styles/camera.css');
comprueba(/body\.on #fila1\s*\{[^}]*flex-wrap:\s*wrap/.test(css), 'la fila del rumbo puede pasar a dos líneas');
comprueba(/body\.on #rumbo\s*\{[^}]*min-width:\s*max-content/.test(css), 'el rumbo no se recorta');
comprueba(!/@media \(orientation:\s*landscape\)/.test(css), 'el aviso no depende de media queries');
comprueba(/body\.on\.apaisado #giro/.test(css), 'aviso de orientación real');
comprueba(!/#invPanel\s*\{[^}]*position:\s*absolute/.test(css), 'la tarjeta del destino no flota');
comprueba(/body\.buscando #invPanel\s*\{[^}]*display:\s*flex/.test(css), 'tarjeta visible durante la búsqueda');
comprueba(/#invPanel\.alcanzado/.test(css), 'tarjeta verde al alcanzar el destino');
comprueba(/transform-origin:\s*50% 0/.test(css), 'las líneas giran sobre la etiqueta');
const bloqueEt = /\.et \{[^}]*\}/.exec(css);
comprueba(Boolean(bloqueEt && /font-size:\s*15px/.test(bloqueEt[0]) && /border-width:\s*2px/.test(bloqueEt[0])), 'etiqueta de 33 px (letra 15, borde 2)');
comprueba(/id="estado"[\s\S]{0,500}?id="invPanel"[\s\S]{0,800}?id="mejor"/.test(html), 'la tarjeta del destino va dentro del panel');
comprueba(html.includes('openstreetmap.org/copyright') && html.includes('creativecommons.org/licenses/by/4.0'), 'atribución visible de datos');

// ---------- versiones, guía y seguridad ----------
console.log('\nversiones y guía');
const vers = [...new Set([html, sw, appSrc, leer('scripts/relieve-worker.js')]
  .flatMap((src) => [...src.matchAll(/\?v=(\d+)/g)].map((m) => m[1])))];
comprueba(vers.length === 1, 'cache-bust unificado: ?v=' + vers.join(', '));
const versionDatosSW = /const VERSION_DATOS = '([^']+)'/.exec(sw)?.[1];
const versionDatosApp = /export const VERSION_DATOS = '([^']+)'/.exec(modulos['state.js'])?.[1];
comprueba(Boolean(versionDatosSW && versionDatosSW === versionDatosApp && /'datos-' \+ VERSION_DATOS/.test(sw)), 'revisión de catálogos coherente: ' + versionDatosSW);
const vSw = /VERSION = 'v(\d+)'/.exec(sw);
comprueba(Boolean(vSw && vSw[1] === vers[0]), 'VERSION del worker coincide con ?v=' + vers.join(','));
comprueba(existe('docs/guia.html') && /id="indice"/.test(leer('docs/guia.html')) && /Calibración de la brújula/.test(leer('docs/guia.html')), 'guía completa con índice y calibración');
comprueba(existe('docs/guia-pueblos.pdf'), 'PDF de la guía incluido');
comprueba(/id="ayudaMarco"/.test(html) && /id="ayudaPdf"/.test(html), 'guía interactiva y descarga PDF');
comprueba(/guia\.html\?embed=1/.test(sw), 'guía precargada sin conexión');
comprueba(/<details id="faltan"/.test(html), 'ajustes plegados');
comprueba(!/maps\.mail\.ru/.test(Object.values(modulos).join('\n')), 'Overpass sin el espejo retirado');

console.log('');
if (fallos.length) {
  console.log('RESULTADO: ' + fallos.length + ' fallo(s)');
  process.exit(1);
}
console.log('RESULTADO: todo correcto');
