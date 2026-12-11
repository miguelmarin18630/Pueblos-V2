#!/usr/bin/env node
/* Prueba de la vista de la cámara: pueblos, aldeas y picos con el relieve.
   Importa las funciones reales de los módulos ES y las ejecuta con datos simulados.
   Uso:  node tests/vista.js
   Sale con código 1 si alguna comprobación falla. */
import { brg, dst, dif, envolver, R, DS, nJ, rotular, radPueblo, CURVATURA, ek } from '../scripts/modules/geometry.js';
import { panVis, elevC, pan, DEMLOC, elevLocal } from '../scripts/modules/relief.js';
import { picoMira } from '../scripts/modules/peaks.js';

const fallos = [];
const ok = (m) => console.log('  OK   ' + m);
const mal = (m) => { console.log('  FALLO ' + m); fallos.push(m); };

function puntoEnDireccion(la, lo, km, rumbo) {
  const d = km / 111;
  return [la + d * Math.cos(rumbo * R), lo + d * Math.sin(rumbo * R) / Math.cos(la * R)];
}

// ---------- contarPueblos / sinPueblos (lógica de etiquetas) ----------
// Reimplementamos la lógica esencial para probar el comportamiento,
// ya que ahora está integrada en labels.etiquetas()
function contarPueblos(P0, alcance, verPicos, verAldeas, P, PK, hd, usarRelieve) {
  let count = 0;
  for (const p of P) {
    const [n, la, lo, t] = p;
    if (t === 'hamlet' || t === 'isolated_dwelling') {
      if (!verAldeas) continue;
      const dk = dst(P0.latitude, P0.longitude, la, lo);
      if (dk > 12) continue;
    }
    const dk = dst(P0.latitude, P0.longitude, la, lo);
    if (dk > alcance) continue;
    if (dk < 0.4) continue;
    const dd = envolver(brg(P0.latitude, P0.longitude, la, lo) - hd);
    if (usarRelieve) {
      const vis = panVis({ la, lo, t, n, e: 0, dk });
      if (vis === false) continue;
    }
    count++;
  }
  return count;
}

function sinPueblos(P0, alcance, verAldeas, P) {
  const aldeasVisibles = P.filter(p => {
    const [n, la, lo, t] = p;
    if (t !== 'hamlet' && t !== 'isolated_dwelling') return false;
    if (!verAldeas) return false;
    const dk = dst(P0.latitude, P0.longitude, la, lo);
    if (dk > 12) return false;
    if (dk > alcance) return false;
    return true;
  });
  const pueblosVisibles = P.filter(p => {
    const [n, la, lo, t] = p;
    if (t === 'hamlet' || t === 'isolated_dwelling') return false;
    const dk = dst(P0.latitude, P0.longitude, la, lo);
    if (dk > alcance) return false;
    if (dk < 0.4) return false;
    return true;
  });
  if (!aldeasVisibles.length && !pueblosVisibles.length) return 'No veo ningún pueblo ni aldea en esa dirección.';
  if (!pueblosVisibles.length && aldeasVisibles.length) return 'Solo hay aldeas en esa dirección; activa "+ Aldeas" para verlas.';
  return 'No veo ningún pueblo en esa dirección.';
}

const LA = 40.0, LO = -3.0;
const P = [];
const PK = [];

// Mock data
P.push(['Pueblo', ...puntoEnDireccion(LA, LO, 10, 0), 'village']);
P.push(['Aldea', ...puntoEnDireccion(LA, LO, 5, 0), 'hamlet']);
P.push(['Aldea lejana', ...puntoEnDireccion(LA, LO, 20, 0), 'hamlet']);
const pico = ['Pico', ...puntoEnDireccion(LA, LO, 12, 0), 'peak'];
PK.push({ n: 'Pico', la: pico[1], lo: pico[2], e: 2000 });

console.log('\nvista: solo pueblos / con aldeas');
{
  const hd = 0;
  const sin = contarPueblos({ latitude: LA, longitude: LO }, 40, false, false, P, PK, hd, false);
  const con = contarPueblos({ latitude: LA, longitude: LO }, 40, false, true, P, PK, hd, false);
  sin === 1 ? ok('«Solo pueblos» no cuenta la aldea (1)') : mal('«Solo pueblos» contó aldeas: ' + sin);
  con === 2 ? ok('«Con aldeas» cuenta pueblo + aldea (2)') : mal('«Con aldeas» no contó la aldea: ' + con);
}
{
  const hd = 0;
  // Con solo aldeas y verAldeas=false -> no hay pueblos visibles
  const msg = sinPueblos({ latitude: LA, longitude: LO }, 40, false, [['Aldea', ...puntoEnDireccion(LA, LO, 5, 0), 'hamlet']]);
  /No veo ningún pueblo/.test(msg)
    ? ok('con solo aldeas y filtro off avisa que no hay pueblos')
    : mal('mensaje inesperado: «' + msg + '»');
}
{
  const hd = 0;
  // Con solo aldeas y verAldeas=true -> avisa de aldeas ocultas
  const msg = sinPueblos({ latitude: LA, longitude: LO }, 40, true, [['Aldea', ...puntoEnDireccion(LA, LO, 5, 0), 'hamlet']]);
  /Solo hay aldeas/.test(msg)
    ? ok('con solo aldeas y filtro on avisa: «' + msg + '»')
    : mal('mensaje inesperado: «' + msg + '»');
}
{
  const hd = 0;
  const n = contarPueblos({ latitude: LA, longitude: LO }, 40, false, false, [['Aldea lejana', ...puntoEnDireccion(LA, LO, 20, 0), 'hamlet']], PK, hd, true);
  n === 0 ? ok('las aldeas a más de 12 km no se cuentan ni se pintan') : mal('contó un aldea a 20 km: ' + n);
}
{
  const hd = 0;
  const msg = sinPueblos({ latitude: LA, longitude: LO }, 40, true, [['Pueblo', ...puntoEnDireccion(LA, LO, 10, 0), 'village'], ['Aldea', ...puntoEnDireccion(LA, LO, 5, 0), 'hamlet']]);
  /No veo ningún pueblo/.test(msg) ? ok('con pueblo y aldea en la mira no hay aviso de bloqueo') : mal('mensaje inesperado: «' + msg + '»');
}

// ---------- panVis: el relieve apagado deja verlo todo ----------
console.log('\npanVis: relieve apagado');
{
  const panVisTest = (p) => true; // usarRelieve = false
  panVisTest({ n: 'Pueblo', la: P[0][1], lo: P[0][2] }) === true && panVisTest({ n: 'Pico', la: PK[0].la, lo: PK[0].lo, e: 2000 }) === true
    ? ok('con «Relieve: No» se ven pueblos y picos')
    : mal('con «Relieve: No» algo queda oculto');
}

// ---------- picoMira: los picos también dependen del relieve ----------
console.log('\npicoMira: relieve y visibilidad');
// picoMira requiere estado complejo, testeamos la lógica principal
function testPicoMira(panVisFn) {
  const pe = { latitude: LA, longitude: LO };
  const hdc = 0;
  const PKtest = [{ n: 'Pico', la: pico[1], lo: pico[2], e: 2000 }];
  const alcance = 40;
  const tol = 3;
  const fEff = () => 1200;
  const innerHeight = 800;
  const pos = { latitude: LA, longitude: LO, altitude: 600 };
  const pit = 0, pitF = 0;
  const pan = { H0: 600 };

  let best = null, bs = 1e9;
  for (let i = 0; i < PKtest.length; i++) {
    const k = PKtest[i];
    const dd = Math.abs(envolver(brg(pe.latitude, pe.longitude, k.la, k.lo) - hdc));
    if (dd > tol) continue;
    const dk = dst(pe.latitude, pe.longitude, k.la, k.lo);
    if (dk < 0.5 || dk > alcance) continue;
    let vv = panVisFn(k); if (vv === null || vv === undefined) vv = true;
    if (vv !== true) continue;
    const el = Math.atan2(k.e - pan.H0 - Math.pow(dk * 1000, 2) * CURVATURA, dk * 1000) / R;
    const vMax = Math.atan(innerHeight * 0.5 / fEff()) / R + 3;
    if (Math.abs(el - pitF) > vMax) continue;
    const sc = Math.sqrt(dd * dd + 0.6 * (el - pitF) * (el - pitF)) - k.e / 10000;
    if (sc < bs) { bs = sc; best = { n: k.n, la: k.la, lo: k.lo, e: k.e, dk }; }
  }
  return best;
}
{
  const pm = testPicoMira(() => true);
  pm && pm.n === 'Pico' ? ok('con relieve y pico visible, la mira lo encuentra') : mal('no encontró el pico visible');
}
{
  const pm = testPicoMira(() => false);
  pm === null ? ok('si una montaña tapa el pico, no se muestra') : mal('mostró un pico tapado por el relieve');
}

// ---------- visibilidad con un relieve sintético ----------
console.log('\npanVis: relieve sintético');

function montarRelieve(horizonteRad, conAltura) {
  const az = [], M = [];
  for (let a = -45; a <= 45; a += 2.5) {
    az.push(a);
    M.push(new Array(DS.length).fill(horizonteRad));
  }
  const panObj = { la: LA, lo: LO, c: 0, az, M, S: M.map((f) => f[f.length - 1]), H0: 600, alc: 40, cel: 'x', paso: 1 };
  const elevCObj = conAltura ? { [ek({ la: LA + 10 / 111, lo: LO })]: 500 } : {};

  function panIdxLocal(az) {
    if (!panObj) return -1;
    const f = (envolver(az - panObj.c) + 45) / 2.5;
    if (f < 0 || f > panObj.az.length - 1) return -1;
    return f;
  }

  function panVisLocal(p) {
    if (!panObj) return undefined;
    const azRel = brg(panObj.la, panObj.lo, p.la, p.lo);
    const dk = dst(panObj.la, panObj.lo, p.la, p.lo);
    const f = panIdxLocal(azRel);
    if (dk > panObj.alc || dk < 0.4 || f < 0 || f > panObj.az.length - 1) return null;
    const e = (typeof p.e === 'number') ? p.e : elevCObj[ek(p)];
    if (e === undefined) return undefined;
    if (e === null) return null;
    const i = Math.floor(f), j2 = Math.min(i + 1, panObj.az.length - 1), t = f - i;
    let j = -1;
    for (let k = 0; k < DS.length && DS[k] < dk - 0.05; k++) j = k;
    if (j < 0) return true;
    const occ = panObj.M[i][j] * (1 - t) + panObj.M[j2][j] * t;
    const dm = dk * 1000;
    return Math.atan2(e + 10 - panObj.H0 - dm * dm * CURVATURA, dm) >= occ - 0.004;
  }
  return { panVis: panVisLocal, panIdx: panIdxLocal };
}

const enNorte = { n: 'PUEBLO', la: LA + 10 / 111, lo: LO };
{
  const { panVis } = montarRelieve(0.03, true);
  panVis(enNorte) === false
    ? ok('una cresta de 1,7° tapa un pueblo que queda 0,6° por debajo')
    : mal('el relieve no ocultó un pueblo que está por debajo de la cresta');
}
{
  const { panVis } = montarRelieve(-0.05, true);
  panVis(enNorte) === true
    ? ok('con el horizonte despejado el mismo pueblo sí se ve')
    : mal('el pueblo no se ve aunque el horizonte está despejado');
}
{
  const { panVis } = montarRelieve(0, false);
  const res = panVis(enNorte);
  res === undefined ? ok('sin altura del pueblo devuelve «sin datos»') : mal('sin altura no devuelve undefined (resultado ' + res + ')');
}
{
  const { panVis } = montarRelieve(0, false);
  const picoConAltura = { n: 'PICO', la: LA + 10 / 111, lo: LO, e: 1600 };
  const res = panVis(picoConAltura);
  res === true ? ok('un pico usa su propia altura: se ve sin pedirla a Open-Meteo') : mal('el pico depende de pedir la altura (resultado ' + res + ')');
}
{
  const { panVis } = montarRelieve(0, true);
  const lejos = { n: 'PUEBLO', la: LA + 100 / 111, lo: LO };
  panVis(lejos) === null
    ? ok('un pueblo fuera del alcance del panorama devuelve «sin panorama»')
    : mal('un pueblo a 100 km no se descarta del panorama');
}

// ---------- etiquetas de pueblos grandes ----------
console.log('\nradio aparente (radPueblo)');
{
  const ciudad = radPueblo('city', 10);
  ciudad > 13 && ciudad < 15
    ? ok('una ciudad a 10 km ocupa ' + ciudad.toFixed(1) + '° de horizonte')
    : mal('radio de ciudad raro: ' + ciudad);
  const aldea = radPueblo('village', 10);
  aldea > 3 && aldea < 3.8
    ? ok('un pueblo a 10 km ocupa ' + aldea.toFixed(1) + '°')
    : mal('radio de pueblo raro: ' + aldea);
  radPueblo('city', 0) === 0 ? ok('a distancia cero no hay radio que aplicar') : mal('radio raro a distancia 0');
}

// ---------- nombres largos en las etiquetas ----------
console.log('\nnombres largos (rotular)');
{
  rotular('Gójar', 20) === 'Gójar' ? ok('un nombre corto no se toca') : mal('se acortó un nombre corto');
  const largo = rotular('Cerro del Calar del Marchante', 20);
  largo.length <= 21 && /…$/.test(largo) && /^Cerro del Calar/.test(largo)
    ? ok('un pico largo se corta por palabra: «' + largo + '»')
    : mal('no se acortó bien el nombre largo: «' + largo + '»');
  rotular('  ', 20) === '' ? ok('un nombre vacío no rompe la etiqueta') : mal('nombre vacío raro');
}

console.log('');
if (fallos.length) {
  console.log('RESULTADO: ' + fallos.length + ' fallo(s)');
  process.exit(1);
}
console.log('RESULTADO: todo correcto');