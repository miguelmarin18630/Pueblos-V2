import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

let servidor, navegador, url;
before(async () => {
  servidor = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [mensaje] = await once(servidor.stdout, 'data');
  url = String(mensaje).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
});

after(async () => {
  if (navegador) await navegador.close();
  if (servidor) servidor.kill();
});

async function escenario(opciones = {}) {
  const contexto = await navegador.newContext({
    viewport: { width: 390, height: 740 },
    permissions: ['geolocation'],
    geolocation: { latitude: 37.1773, longitude: -3.5986, accuracy: 10 },
    ...opciones,
  });
  const externos = [];
  await contexto.route('**/*', route => {
    if (route.request().url().startsWith(url + '/')) return route.continue();
    externos.push(route.request().url());
    return route.abort();
  });
  const pagina = await contexto.newPage();
  const errores = [];
  const consola = [];
  pagina.on('pageerror', error => errores.push(error.message));
  pagina.on('console', msg => {
    consola.push(`[${msg.type()}] ${msg.text()}`);
  });
  pagina.on('requestfailed', req => {
    consola.push('REQUEST FAILED: ' + req.url() + ' - ' + req.failure().errorText);
  });
  await pagina.addInitScript(() => {
    const gps = navigator.geolocation;
    const get = gps.getCurrentPosition.bind(gps);
    const watch = gps.watchPosition.bind(gps);
    const clear = gps.clearWatch.bind(gps);
    const activos = new Set();
    window.pruebaSensores = { gps: 0, camara: 0, activos };
    gps.getCurrentPosition = (...args) => { window.pruebaSensores.gps++; return get(...args); };
    gps.watchPosition = (...args) => { const id = watch(...args); activos.add(id); return id; };
    gps.clearWatch = id => { activos.delete(id); clear(id); };
    navigator.mediaDevices.getUserMedia = async () => {
      window.pruebaSensores.camara++;
      throw new DOMException('Permiso simulado', 'NotAllowedError');
    };
    localStorage.setItem('guiaVista', '1');
  });
  await pagina.goto(url + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  try {
    await pagina.waitForFunction(() => window.__motorListo === true, { timeout: 120000 });
    console.log('  DEBUG: __motorListo became true!');
  } catch (e) {
    const logs = await pagina.evaluate(() => window.__motorListo);
    console.log('  DEBUG: __motorListo =', logs);
    const errs = await pagina.evaluate(() => { const e = document.getElementById('__falla'); return e ? e.textContent : 'no fallo'; });
    console.log('  DEBUG: fallo element =', errs);
    const scripts = await pagina.evaluate(() => Array.from(document.scripts).map(s => ({ src: s.src, type: s.type, defer: s.defer })));
    console.log('  DEBUG: scripts =', JSON.stringify(scripts));
    console.log('  DEBUG: console errors =', consola.join('; '));
    throw e;
  }
  return { contexto, pagina, errores, externos };
}

test('la portada cabe y el buscador ofrece rumbo sin pedir sensores', { timeout: 120000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  try {
    assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), 320);
    await pagina.locator('#buscarPortada').click();
    await pagina.locator('#buscar').waitFor({ state: 'visible' });
    // Wait for catalog to be ready (manual polling)
    for (let i = 0; i < 60; i++) {
      const ready = await pagina.evaluate(() => window.P && window.P.length > 1000);
      if (ready) break;
      await pagina.waitForTimeout(1000);
    }
    const catalogSize = await pagina.evaluate(() => window.P ? window.P.length : 0);
    console.log('  DEBUG: catalog size =', catalogSize);
    if (catalogSize === 0) throw new Error('Catálogo no cargó (window.P vacío)');
    await pagina.locator('#buscarOrigenCambiar').click();
    await pagina.waitForTimeout(500);
    await pagina.locator('#buscarTexto').fill('Granada');
    await pagina.locator('#buscarLista .irb').filter({ hasText: /^● Granada$/ }).first().click();
    await pagina.locator('#buscarTexto').fill('Albolote');
    await pagina.locator('#buscarLista .irb').filter({ hasText: /Albolote/ }).first().click();
    await pagina.locator('#buscarIr').click();
    assert.match(await pagina.locator('#buscarDetalle').innerText(), /Albolote.*km.*°/);
    assert.deepEqual(await pagina.evaluate(() => [pruebaSensores.gps, pruebaSensores.camara]), [0, 0]);
    for (let i = 0; i < 12; i++) {
      await pagina.keyboard.press('Tab');
      const foco = await pagina.evaluate(() => ({ dentro: document.querySelector('#buscar').contains(document.activeElement), id: document.activeElement.id || document.activeElement.tagName }));
      assert.equal(foco.dentro, true, 'Tab ' + (i + 1) + ' movió el foco a ' + foco.id);
    }
    await pagina.keyboard.press('Escape');
    assert.equal(await pagina.evaluate(() => document.activeElement.id), 'buscarPortada');
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('la flecha espera una brújula válida y salir cancela el seguimiento', { timeout: 120000 }, async () => {
  const { contexto, pagina, errores } = await escenario();
  try {
    await pagina.locator('#buscarPortada').click();
    await pagina.locator('#buscar').waitFor({ state: 'visible' });
    for (let i = 0; i < 60; i++) {
      const ready = await pagina.evaluate(() => window.P && window.P.length > 1000);
      if (ready) break;
      await pagina.waitForTimeout(1000);
    }
    const catalogSize = await pagina.evaluate(() => window.P ? window.P.length : 0);
    if (catalogSize === 0) throw new Error('Catálogo no cargó (window.P vacío)');
    await pagina.locator('#buscarTexto').fill('Albolote');
    await pagina.locator('#buscarLista .irb').filter({ hasText: /Albolote/ }).first().click();
    await pagina.locator('#buscarVisor').click();
    await pagina.locator('#permok').click();
    await pagina.locator('body.on').waitFor({ state: 'attached' });
    assert.equal(await pagina.locator('#invFlecha').isVisible(), false);
    assert.match(await pagina.locator('#invIndicacion').innerText(), /esperando brújula/);
    await pagina.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 30, beta: 90, gamma: 0, absolute: true })));
    await pagina.locator('body.rumbo-listo').waitFor({ state: 'attached' });
    assert.equal(await pagina.locator('#invFlecha').isVisible(), true);
    await pagina.locator('#salir').click();
    await pagina.locator('#confsi').click();
    await pagina.locator('body.on').waitFor({ state: 'detached' });
    assert.equal(await pagina.evaluate(() => pruebaSensores.activos.size), 0);
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('descarga sin conexión y guía incrustada, con caché de otras apps intacta', { timeout: 45000 }, async () => {
  const { contexto, pagina, errores, externos } = await escenario();
  try {
    for (let i = 0; i < 30; i++) {
      const sw = await pagina.evaluate(() => !!navigator.serviceWorker.controller);
      if (sw) break;
      await pagina.waitForTimeout(1000);
    }
    assert.equal(await pagina.request.get(url + '/MANUAL_CONTINUACION.md').then(r => r.status()), 404);
    await pagina.evaluate(() => caches.open('otra-aplicacion'));
    await pagina.locator('#offlinePortada').click();
    await pagina.locator('#offlineDescargar').click();
    for (let i = 0; i < 30; i++) {
      const done = await pagina.evaluate(() => document.querySelector('#offlineProgreso')?.value === '3');
      if (done) break;
      await pagina.waitForTimeout(1000);
    }
    await contexto.setOffline(true);
    await pagina.reload();
    await pagina.locator('#vconsejos').click();
    const guia = pagina.frameLocator('#ayudaMarco');
    await guia.locator('#indice').waitFor();
    assert.equal(await pagina.evaluate(async () => (await caches.keys()).includes('otra-aplicacion')), true);
    assert.deepEqual(errores, []);
    assert.deepEqual(externos, []);
  } finally { await contexto.close(); }
});

test('los lugares importados se guardan y la última ubicación se puede borrar', { timeout: 120000 }, async () => {
  const { contexto, pagina, errores } = await escenario();
  try {
    await pagina.locator('#misTarjeta').click();
    const lugar = { n: 'Mi pueblo de prueba', la: 37, lo: -3, t: 'village' };
    await pagina.locator('#archivoLugares').setInputFiles({
      name: 'lugares.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ formato: 'pueblos-v2', lugares: [lugar, lugar] })),
    });
    await pagina.locator('#confirmarLugares').click();
    await pagina.locator('#alista').getByText(lugar.n).waitFor();
    const [exportacion] = await Promise.all([
      pagina.waitForEvent('download'),
      pagina.locator('#exportarLugares').click(),
    ]);
    const copia = JSON.parse(await readFile(await exportacion.path(), 'utf8'));
    assert.equal(copia.formato, 'pueblos-v2');
    assert.deepEqual(copia.lugares, [lugar]);
    await pagina.reload();
    await pagina.locator('#misTarjeta').click();
    assert.equal(await pagina.locator('#alista').getByText(lugar.n).count(), 1);
    await pagina.locator('#acerra').click();
    await pagina.evaluate(() => localStorage.setItem('ubiUltima', JSON.stringify({ la: 37, lo: -3, t: Date.now() })));
    await pagina.locator('#faltaT').click();
    await pagina.locator('#borrarUbicacion').click();
    assert.equal(await pagina.evaluate(() => localStorage.getItem('ubiUltima')), null);
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});