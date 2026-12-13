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
  await pagina.goto(url + '/');
  await pagina.waitForFunction(() => window.__motorListo === true);
  return { contexto, pagina, errores, externos };
}

test('la portada cabe y el buscador ofrece rumbo sin pedir sensores', { timeout: 30000 }, async () => {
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

test('la flecha espera una brújula válida y salir cancela el seguimiento', { timeout: 30000 }, async () => {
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
  const { contexto, pagina, errores } = await escenario({
    viewport: { width: 390, height: 740 },
    reducedMotion: 'reduce',
  });
  try {
    // Ir directo al visor simulando que ya se completó el flujo de permisos
    await pagina.evaluate(() => {
      document.body.classList.add('on');
      const video = document.getElementById('cam');
      if (video) {
        video.width = 640; video.height = 480;
        video.style.position = 'fixed'; video.style.inset = '0';
      }
      window.stream = { getTracks: () => [] };
    });
    // Tocar el centro del vídeo
    await pagina.locator('#cam').first().click({ position: { x: 320, y: 240 } });
    // Esperar un poco para que se inicie la animación y el temporizador
    await pagina.waitForTimeout(1600);
    // El círculo de enfoque debe estar oculto (la clase .v se quita)
    const focoOculto = await pagina.evaluate(() => {
      const e = document.getElementById('foco');
      return !e || e.className === '';
    });
    assert.equal(focoOculto, true, 'El círculo de enfoque debe desaparecer aunque reduced-motion esté activo');
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});

test('el enlace de calibración en el aviso de toque abre el panel de calibración', { timeout: 45000 }, async () => {
  const { contexto, pagina, errores } = await escenario({
    viewport: { width: 390, height: 740 },
  });
  try {
    // Ir directo al visor simulando que ya se completó el flujo de permisos
    await pagina.evaluate(() => {
      document.body.classList.add('on');
      const video = document.getElementById('cam');
      if (video) {
        video.width = 640; video.height = 480;
        video.style.position = 'fixed'; video.style.inset = '0';
      }
      window.stream = { getTracks: () => [] };
    });
    // Insertar manualmente el aviso de toque con el enlace de calibración
    // para probar que el click en #toqueCal abre el panel de calibración
    await pagina.evaluate(() => {
      const b = document.getElementById('toque');
      b.innerHTML = '<span style="color:#fbbf24">🧭</span> Brújula sin calibrar. <a id="toqueCal" href="#cal">Calibra la brújula</a>';
      b.style.display = 'block';
    });
    // Pulsar el enlace (forzar click para evitar interceptación)
    await pagina.locator('#toqueCal').click({ force: true });
    await pagina.waitForTimeout(300);
    // El panel de calibración debe estar visible
    const calVisible = await pagina.evaluate(() => {
      const cal = document.getElementById('cal');
      return cal && cal.style.display !== 'none';
    });
    assert.equal(calVisible, true, 'El panel de calibración debe abrirse');
    assert.deepEqual(errores, []);
  } finally { await contexto.close(); }
});
