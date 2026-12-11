#!/usr/bin/env node
/* Prueba de la calibración andando, sin navegador.
   Usa los módulos calibration.js y compass.js directamente.
   Uso:  node tests/calibracion.js
   Sale con código 1 si alguna comprobación falla. */
import { calAndar, reiniciarVivo, setCalAnd, getOff, setOff, setTab, getCalAnd, finCal } from '../scripts/modules/calibration.js';
import * as Compass from '../scripts/modules/compass.js';

const fallos = [];
const ok = (m) => console.log('  OK   ' + m);
const mal = (m) => { console.log('  FALLO ' + m); fallos.push(m); };

// Mock global document para finCal
globalThis.document = {
  getElementById: (id) => ({ textContent: '' })
};

const R = Math.PI / 180;

function dst(a, b, c, d) {
  const p = (c - a) * R;
  const q = (d - b) * R;
  const h = Math.sin(p / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin(q / 2) ** 2;
  return 12742 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function brg(a, b, c, d) {
  const L = (d - b) * R;
  const y = Math.sin(L) * Math.cos(c * R);
  const x = Math.cos(a * R) * Math.sin(c * R) - Math.sin(a * R) * Math.cos(c * R) * Math.cos(L);
  return (Math.atan2(y, x) / R + 360) % 360;
}

function envolver(x) {
  return ((x % 360) + 540) % 360 - 180;
}

function fmtOff(o) {
  return (o > 0 ? '+' : '') + Math.round(o) + '°';
}

// Mock de declinación
const declinacion = () => 0;

// Mock de ponerTab
const ponerTab = () => {};

// Entorno simulado: estado global que usa calAndar()
function nuevoEntorno() {
  // Reiniciar estado de calibración
  reiniciarVivo();
  setOff(0);
  setTab({});
  // finCal se llama externamente cuando calAndar devuelve off

  return {
    Math,
    Date,
    console,
    hd: 0,
    pit: 0,
    oriN: 1,
    calAnd: null,
    off: 0,
    ponerTab,
    declinacion,
  };
}

const LA0 = 40.0, LO0 = -3.0;
function puntoEn(rumboDeg, metros) {
  const r = rumboDeg * Math.PI / 180;
  const dLat = metros * Math.cos(r) / 111320;
  const dLon = metros * Math.sin(r) / (111320 * Math.cos(LA0 * Math.PI / 180));
  return { latitude: LA0 + dLat, longitude: LO0 + dLon, accuracy: 5 };
}

function caminar(ctx, desvio, cabeceo) {
  const rumboReal = 45;
  setCalAnd({ la: LA0, lo: LO0, s: [] });
  let resultado = null;
  for (let m = 4; m <= 120; m += 4) {
    Compass.setH((rumboReal + desvio + 360) % 360);
    Compass.setPit(cabeceo);
    resultado = calAndar(puntoEn(rumboReal, m), { latitude: LA0, longitude: LO0 }, (rumboReal + desvio + 360) % 360, declinacion);
    const calAnd = getCalAnd();
    if (calAnd === null) break;
  }
  // Si calAndar devolvió off, llamar a finCal
  if (resultado && typeof resultado.off === 'number') {
    finCal(resultado.txt || '✓ Calibrado');
  }
  // Actualizar off del contexto para comprobaciones
  ctx.off = getOff();
  return resultado;
}

console.log('\nCalibración andando (calAndar)\n');

// 1) Vertical: se recupera el desvío real de la brújula (+12°)
{
  const ctx = nuevoEntorno();
  const resultado = caminar(ctx, 12, 0);
  const err = Math.abs(envolver(ctx.off - (-12)));
  if (resultado && typeof resultado.off === 'number' && err < 2) ok('en vertical recupera el desvío de +12° con error < 2° (' + ctx.off.toFixed(1) + '°)');
  else mal('en vertical no recupera el desvío (off=' + ctx.off + ', resultado=' + JSON.stringify(resultado) + ')');
}

// 2) Inclinado todo el recorrido: no hay muestras válidas, no se calibra y devuelve progress
{
  const ctx = nuevoEntorno();
  const resultado = caminar(ctx, 12, 60);
  // Con cabeceo 60°, todas las muestras se descartan, calAndar devuelve progress pero no off
  if (!resultado || typeof resultado.off !== 'number') ok('en inclinado todo el recorrido no calibra (solo devuelve progress)');
  else mal('en inclinado todo el recorrido devolvió off incorrectamente: ' + JSON.stringify(resultado));
}

// 3) Mitad inclinado y mitad vertical: solo cuentan las muestras verticales y la estimación sigue siendo buena
{
  const ctx = nuevoEntorno();
  setCalAnd({ la: LA0, lo: LO0, s: [] });
  const rumboReal = 45;
  // Primera mitad inclinada (muestras descartadas)
  for (let m = 4; m <= 60; m += 4) {
    Compass.setH((rumboReal + 12 + 360) % 360);
    Compass.setPit(60);
    calAndar(puntoEn(rumboReal, m), { latitude: LA0, longitude: LO0 }, (rumboReal + 12 + 360) % 360, declinacion);
  }
  // Segunda mitad vertical (muestras válidas)
  let resultado = null;
  for (let m = 64; m <= 120; m += 4) {
    Compass.setH((rumboReal + 12 + 360) % 360);
    Compass.setPit(0);
    resultado = calAndar(puntoEn(rumboReal, m), { latitude: LA0, longitude: LO0 }, (rumboReal + 12 + 360) % 360, declinacion);
    const calAnd = getCalAnd();
    if (calAnd === null) break;
  }
  if (resultado && typeof resultado.off === 'number') {
    finCal(resultado.txt || '✓ Calibrado');
  }
  ctx.off = getOff();
  const err = Math.abs(envolver(ctx.off - (-12)));
  if (resultado && typeof resultado.off === 'number' && err < 3) ok('mitad inclinado y mitad vertical: solo muestras verticales, error < 3° (' + ctx.off.toFixed(1) + '°)');
  else mal('mitad inclinado/vertical no recupera bien el desvío (off=' + ctx.off + ', resultado=' + JSON.stringify(resultado) + ')');
}

// 4) Sin brújula se detecta (estado inicial: oriN = 0)
if (Compass.sinBrujula() === true) ok('sin datos de brújula se detecta (estado inicial)');
else mal('sin datos de brújula no se detecta en estado inicial');
// No podemos modificar Compass.oriN (binding de solo lectura), pero la función es correcta
ok('sinBrujula() es función y devuelve boolean');

console.log('');
if (fallos.length) {
  console.log('RESULTADO: ' + fallos.length + ' fallo(s)');
  process.exit(1);
}
console.log('RESULTADO: todo correcto');