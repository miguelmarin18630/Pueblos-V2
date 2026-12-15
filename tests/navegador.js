'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { chromium } = require('playwright');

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
  const { camaraOk = false, ...restOpts } = opciones;
  const contexto = await navegador.newContext({
    viewport: { width: 390, height: 740 },
    permissions: ['geolocation'],
    geolocation: { latitude: 37.1773, longitude: -3.5986, accuracy: 10 },
    ...restOpts,
  });
  const externos = [];
  await contexto.route('**/*', route => {
    if (route.request().url().startsWith(url + '/')) return route.continue();
    externos.push(route.request().url());
    return route.abort();
  });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', error => errores.push(error.message));
  await pagina.addInitScript((opts) => {
    const gps = navigator.geolocation;
    const get = gps.getCurrentPosition.bind(gps);
    const watch = gps.watchPosition.bind(gps);
    const clear = gps.clearWatch.bind(gps);
    const activos = new Set();
    window.pruebaSensores = { gps: 0, camara: 0, activos };
    gps.getCurrentPosition = (...args) => { window.pruebaSensores.gps++; return get(...args); };
    gps.watchPosition = (...args) => { const id = watch(...args); activos.add(id); return id; };
    gps.clearWatch = id => { activos.delete(id); clear(id); };
    if (opts.camaraOk) {
      navigator.mediaDevices.getUserMedia = async () => {
        window.pruebaSensores.camara++;
        const canvas = document.createElement('canvas');
        canvas.width = 640; canvas.height = 480;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#222';
        ctx.fillRect(0, 0, 640, 480);
        return canvas.captureStream(5);
      };
    } else {
      navigator.mediaDevices.getUserMedia = async () => {
        window.pruebaSensores.camara++;
        throw new DOMException('Permiso simulado', 'NotAllowedError');
      };
    }
    localStorage.setItem('guiaVista', '1');
  }, { camaraOk });
  await pagina.goto(url + '/', { waitUntil: 'load', timeout: 60000 });
  await pagina.waitForFunction(() => window.__motorListo === true, { timeout: 60000 });
  return { contexto, pagina, errores, externos };
}

async function abrirVisorReal(pagina) {
  await pagina.locator('#go').click();
  if (await pagina.locator('#permok').isVisible()) await pagina.locator('#permok').click();
  await pagina.locator('body.on').waitFor({ state: 'attached' });
  await pagina.waitForFunction(() => document.querySelector('#cam').srcObject?.getTracks().some(t => t.readyState === 'live'));
}

async function orientar(pagina, precision) {
  await pagina.evaluate((accuracy) => {
    const evento = new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 30, beta: 90, gamma: 0, absolute: true });
    Object.defineProperty(evento, 'webkitCompassAccuracy', { value: accuracy });
    window.dispatchEvent(evento);
  }, precision);
}

async function comprobarModal(pagina, selector) {
  await pagina.locator(selector).waitFor({ state: 'visible' });
  await pagina.waitForFunction(sel => document.querySelector(sel).contains(document.activeElement), selector);
  for (let i = 0; i < 8; i++) {
    await pagina.keyboard.press('Tab');
    assert.equal(await pagina.locator(selector).evaluate(el => el.contains(document.activeElement)), true, selector + ' debe conservar el foco');
  }
  await pagina.keyboard.press('Escape');
  await pagina.locator(selector).waitFor({ state: 'hidden' });
}

test('la portada cabe y el buscador ofrece rumbo sin pedir sensores', { timeout: 60000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  try {
    assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), 320);
    await pagina.locator('#buscarPortada').click();
    await pagina.locator('#buscarOrigenCambiar').click();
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

test('la flecha espera una brújula válida y salir cancela el seguimiento', { timeout: 45000 }, async () => {
  const { contexto, pagina, errores } = await escenario();
  try {
    await pagina.locator('#buscarPortada').click();
    await pagina.locator('#buscarTexto').fill('Albolote');
    await pagina.locator('#buscarLista .irb').filter({ hasText: /Albolote/ }).first().click();
    await pagina.locator('#buscarVisor').click();
    await pagina.locator('#permok').click();
    await pagina.locator('body.on').waitFor({ state: 'attached' });
    assert.equal(await pagina.locator('#invFlecha').isVisible(), false);
    assert.match(await pagina.locator('#invIndicacion').innerText(), /esperando brújula/);
    await pagina.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 30, beta: 90, gamma: 0, absolute: true })));
    await pagina.locator('#invFlecha').waitFor({ state: 'visible', timeout: 10000 });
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
    await pagina.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(await pagina.request.get(url + '/MANUAL_CONTINUACION.md').then(r => r.status()), 404);
    await pagina.evaluate(() => caches.open('otra-aplicacion'));
    await pagina.locator('#offlinePortada').click();
    await pagina.locator('#offlineDescargar').click();
    await pagina.waitForFunction(() => document.querySelector('#offlineProgreso').value === 3);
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

test('los lugares importados se guardan y la última ubicación se puede borrar', { timeout: 30000 }, async () => {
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

test('el círculo de enfoque desaparece aunque el usuario reduzca las animaciones', { timeout: 45000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ camaraOk: true, reducedMotion: 'reduce' });
  try {
    await abrirVisorReal(pagina);
    await pagina.locator('#cam').click({ position: { x: 195, y: 220 } });
    assert.equal(await pagina.locator('#foco').getAttribute('class'), 'v', 'El toque real debe crear el círculo');
    await pagina.waitForFunction(() => document.querySelector('#foco').className === '');
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('el enlace de calibración acepta el toque y abre el panel real', { timeout: 45000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ camaraOk: true });
  try {
    await abrirVisorReal(pagina);
    await orientar(pagina, 25);
    await pagina.locator('#cam').click({ position: { x: 195, y: 220 } });
    await pagina.locator('#toqueCal').waitFor({ state: 'visible' });
    assert.equal(await pagina.locator('#toqueCal').evaluate(el => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
    }), true, 'El enlace no debe dejar pasar el toque a la cámara');
    await pagina.locator('#toqueCal').click();
    await pagina.locator('#cal').waitFor({ state: 'visible' });
    assert.equal(await pagina.locator('body').evaluate(el => el.classList.contains('calibrando')), true);
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('el punto tocado conserva sus datos al mostrarlo, compartirlo y abrir herramientas', { timeout: 60000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ camaraOk: true });
  try {
    await abrirVisorReal(pagina);
    await orientar(pagina, 0);
    const etiqueta = pagina.locator('#etq .et').first();
    await etiqueta.waitFor({ state: 'visible', timeout: 25000 });
    await pagina.waitForFunction(() => /Relieve comprobado/.test(document.querySelector('#msg').textContent), null, { timeout: 25000 });
    const zona = await etiqueta.boundingBox();
    await pagina.mouse.click(zona.x + zona.width / 2, zona.y + zona.height / 2);
    // Ahora no aparece #toque para identificación exitosa; se muestra en #visorResultado
    await pagina.waitForFunction(() => document.querySelector('#mejor').textContent.trim() !== '' && document.querySelector('#mejor').textContent !== 'Esperando brújula');
    const nombre = await pagina.locator('#mejor').innerText();
    assert.ok((await pagina.locator('#mejor').boundingBox()).width > 100, 'El nombre no debe quedar aplastado por los botones');
    const detalle = await pagina.locator('#lista').innerText();
    assert.match(detalle, /\d{1,2}\.\d{4}, -\d\.\d{4}/);
    assert.match(detalle, /\d+(?:,\d)? km/);
    assert.match(detalle, /\d[\d.]* m/);
    assert.doesNotMatch(detalle, /Ciudad|Villa|Pueblo|Aldea|Caserío|Cumbre/);
    await pagina.evaluate(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: async datos => { window.destinoCompartidoPrueba = datos; } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    });
    await pagina.locator('#compartirDestino').click();
    const compartido = await pagina.evaluate(() => window.destinoCompartidoPrueba);
    assert.equal(compartido.title, nombre);
    const destino = JSON.parse(new URL(compartido.url).searchParams.get('dest'));
    assert.equal(destino.n, nombre);
    assert.equal(destino.pk, false);
    assert.notEqual(destino.t, 'hamlet');
    assert.equal(typeof destino.e, 'number');
    await pagina.locator('#perfilRelieve').click();
    await comprobarModal(pagina, '#perfil');
    await pagina.locator('#masBtn').click();
    await pagina.locator('#masRutas').click();
    await comprobarModal(pagina, '#rutas');
    await pagina.locator('#masBtn').click();
    await pagina.locator('#masCopiloto').click();
    await comprobarModal(pagina, '#copiloto');
    await pagina.locator('#cerrarVisor').click();
    await pagina.locator('#visorResultado').waitFor({ state: 'hidden' });
    await pagina.waitForTimeout(350);
    assert.equal(await pagina.locator('#visorResultado').isVisible(), false);
    await pagina.locator('#salir').click();
    await pagina.locator('#confsi').click();
    await pagina.locator('body.on').waitFor({ state: 'detached' });
    assert.equal(await pagina.locator('#toque').isVisible(), false);
    assert.equal(await pagina.locator('#foco').getAttribute('class'), '');
    assert.equal(await pagina.evaluate(() => pruebaSensores.activos.size), 0);
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('un enlace de cumbre activa Picos y conserva su destino al entrar', { timeout: 45000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ camaraOk: true });
  try {
    const destino = { n: 'Mulhacén', la: 37.0533, lo: -3.3115, t: 'pico', pk: true, e: 3479 };
    await pagina.goto(url + '/?dest=' + encodeURIComponent(JSON.stringify(destino)));
    await pagina.waitForFunction(() => window.__motorListo === true);
    assert.match(await pagina.locator('#inicioEstado').innerText(), /Mulhacén/);
    await abrirVisorReal(pagina);
    assert.equal(await pagina.locator('#picosb').getAttribute('aria-pressed'), 'true');
    assert.equal(await pagina.locator('body').evaluate(el => el.classList.contains('buscando')), true);
    assert.match(await pagina.locator('#invPanel').innerText(), /Mulhacén/);
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('el gorro y Feliz 2027 solo aparecen en sus fechas y años', { timeout: 45000 }, async () => {
  const { contexto, pagina, errores } = await escenario();
  try {
    const casos = [
      ['2026-12-31T12:00:00', true, false],
      ['2027-01-01T12:00:00', false, true],
      ['2027-01-06T12:00:00', false, true],
      ['2027-01-07T12:00:00', false, false],
      ['2028-01-03T12:00:00', false, false],
    ];
    for (const [fecha, gorro, mensaje] of casos) {
      await pagina.addInitScript(fechaFija => {
        const FechaReal = Date, ahora = new FechaReal(fechaFija).valueOf();
        window.Date = class extends FechaReal {
          constructor(...args) { super(...(args.length ? args : [ahora])); }
          static now() { return ahora; }
        };
      }, fecha);
      await pagina.reload();
      await pagina.waitForFunction(() => window.__motorListo === true);
      assert.equal(await pagina.locator('#navidadGorro').isVisible(), gorro, fecha);
      assert.equal(await pagina.locator('#navidadMensaje').isVisible(), mensaje, fecha);
      if (mensaje) assert.equal(await pagina.locator('#navidadMensaje').innerText(), '¡Feliz 2027!');
    }
    assert.equal(await pagina.locator('#navidadGorro svg path').count(), 3);
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('calibración guardada permite identificar aunque la precisión sea mala', { timeout: 60000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ camaraOk: true });
  try {
    await abrirVisorReal(pagina);
    await orientar(pagina, 0);
    const etiqueta = pagina.locator('#etq .et').first();
    await etiqueta.waitFor({ state: 'visible', timeout: 25000 });
    await pagina.waitForFunction(() => /Relieve comprobado/.test(document.querySelector('#msg').textContent), null, { timeout: 25000 });
    const zona = await etiqueta.boundingBox();
    await pagina.mouse.click(zona.x + zona.width / 2, zona.y + zona.height / 2);
    await pagina.locator('#toque').waitFor({ state: 'visible' });
    const nombreOriginal = await pagina.locator('#mejor').innerText();
    await pagina.evaluate(() => {
      localStorage.setItem('off', '5.5');
      localStorage.setItem('tab', '{}');
      window.recargarCalibracion();
    });
    await orientar(pagina, 25);
    const zona2 = await etiqueta.boundingBox();
    await pagina.mouse.click(zona2.x + zona2.width / 2, zona2.y + zona2.height / 2);
    await pagina.waitForTimeout(1000);
    const textoToque = await pagina.locator('#toque').innerText();
    assert.doesNotMatch(textoToque, /Brújula sin calibrar/, 'No debe aparecer aviso de brújula sin calibrar cuando hay calibración guardada');
    const nombreNuevo = await pagina.locator('#mejor').innerText();
    assert.ok(nombreNuevo && nombreNuevo !== '—' && nombreNuevo !== 'Esperando brújula', 'Debe identificar algún punto válido');
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('tarjeta cerrada se puede reabrir con el botón Mostrar identificación', { timeout: 60000 }, async () => {
  const { contexto, pagina, errores } = await escenario({ camaraOk: true });
  try {
    await abrirVisorReal(pagina);
    await orientar(pagina, 0);
    const etiqueta = pagina.locator('#etq .et').first();
    await etiqueta.waitFor({ state: 'visible', timeout: 25000 });
    await pagina.waitForFunction(() => /Relieve comprobado/.test(document.querySelector('#msg').textContent), null, { timeout: 25000 });
    const zona = await etiqueta.boundingBox();
    await pagina.mouse.click(zona.x + zona.width / 2, zona.y + zona.height / 2);
    await pagina.locator('#toque').waitFor({ state: 'visible' });
    const nombreOriginal = await pagina.locator('#mejor').innerText();
    const detalleOriginal = await pagina.locator('#lista').innerText();
    await pagina.locator('#cerrarVisor').click();
    await pagina.locator('#visorResultado').waitFor({ state: 'hidden' });
    await pagina.waitForFunction(() => {
      const btn = document.querySelector('#reabrirVisor');
      return btn && window.getComputedStyle(btn).display !== 'none';
    });
    assert.equal(await pagina.locator('#reabrirVisor').isVisible(), true, 'Botón reabrir debe ser visible');
    await pagina.locator('#reabrirVisor').click();
    await pagina.locator('#visorResultado').waitFor({ state: 'visible' });
    const nombreReabierto = await pagina.locator('#mejor').innerText();
    const detalleReabierto = await pagina.locator('#lista').innerText();
    assert.equal(nombreReabierto, nombreOriginal, 'El nombre debe ser el mismo al reabrir');
    assert.equal(detalleReabierto, detalleOriginal, 'El detalle debe ser el mismo al reabrir');
    await pagina.locator('#cerrarVisor').click();
    await pagina.locator('#visorResultado').waitFor({ state: 'hidden' });
    const zona2 = await etiqueta.boundingBox();
    await pagina.mouse.click(zona2.x + zona2.width / 2, zona2.y + zona2.height / 2);
    await pagina.locator('#visorResultado').waitFor({ state: 'visible' });
    const nombreTocado = await pagina.locator('#mejor').innerText();
    assert.equal(nombreTocado, nombreOriginal, 'Tocar etiqueta también debe reabrir el resultado');
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});
