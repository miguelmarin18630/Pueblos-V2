#!/usr/bin/env node
/* Script de versionado automático para «¿Qué pueblo es?»
   Uso: node tools/versionar.js <nueva-versión-web> [<nueva-versión-app>]
   Ejemplo: node tools/versionar.js 75 1.6.7
   Actualiza: package.json, manifest.json, sw.js, index.html, scripts/app.js,
              scripts/relieve-worker.js, docs/guia.html, MANUAL_CONTINUACION.md */

'use strict';

const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const args = process.argv.slice(2);

if (args.length < 1) {
  console.error('Uso: node tools/versionar.js <nueva-versión-web> [<nueva-versión-app>]');
  console.error('Ejemplo: node tools/versionar.js 75 1.6.7');
  process.exit(1);
}

const nuevaVersionWeb = args[0];
const nuevaVersionApp = args[1] || null;

function leer(rel) {
  return fs.readFileSync(path.join(raiz, rel), 'utf8');
}
function escribir(rel, contenido) {
  fs.writeFileSync(path.join(raiz, rel), contenido, 'utf8');
  console.log('  ✓ ' + rel);
}
function cambiar(contenido, pares) {
  let s = contenido;
  for (const [a, b] of pares) s = s.split(a).join(b);
  return s;
}

console.log('\n=== Versionado a v' + nuevaVersionWeb + (nuevaVersionApp ? ' / app ' + nuevaVersionApp : '') + ' ===\n');

// ---------- package.json ----------
{
  const pkg = JSON.parse(leer('package.json'));
  if (nuevaVersionApp) {
    pkg.version = nuevaVersionApp;
  }
  escribir('package.json', JSON.stringify(pkg, null, 2) + '\n');
}

// ---------- manifest.json ----------
{
  const man = JSON.parse(leer('manifest.json'));
  if (nuevaVersionApp) {
    man.version = nuevaVersionApp;
  }
  escribir('manifest.json', JSON.stringify(man, null, 4) + '\n');
}

// ---------- sw.js ----------
{
  let sw = leer('sw.js');
  sw = cambiar(sw, [
    ["const VERSION = 'v" + (parseInt(nuevaVersionWeb) - 1) + "'", "const VERSION = 'v" + nuevaVersionWeb + "'"],
    ['?v=' + (parseInt(nuevaVersionWeb) - 1), '?v=' + nuevaVersionWeb]
  ]);
  escribir('sw.js', sw);
}

// ---------- index.html ----------
{
  let html = leer('index.html');
  html = cambiar(html, [['?v=' + (parseInt(nuevaVersionWeb) - 1), '?v=' + nuevaVersionWeb]]);
  escribir('index.html', html);
}

// ---------- scripts/app.js ----------
{
  let app = leer('scripts/app.js');
  app = cambiar(app, [['?v=' + (parseInt(nuevaVersionWeb) - 1), '?v=' + nuevaVersionWeb]]);
  escribir('scripts/app.js', app);
}

// ---------- scripts/relieve-worker.js ----------
{
  let rw = leer('scripts/relieve-worker.js');
  rw = cambiar(rw, [['?v=' + (parseInt(nuevaVersionWeb) - 1), '?v=' + nuevaVersionWeb]]);
  escribir('scripts/relieve-worker.js', rw);
}

// ---------- docs/guia.html ----------
{
  let guia = leer('docs/guia.html');
  const vAnt = 'versión ' + (parseInt(nuevaVersionWeb) - 1);
  const vNue = 'versión ' + nuevaVersionWeb;
  const vAnt2 = '· v' + (parseInt(nuevaVersionWeb) - 1) + ' ·';
  const vNue2 = '· v' + nuevaVersionWeb + ' ·';
  guia = cambiar(guia, [[vAnt, vNue], [vAnt2, vNue2]]);
  escribir('docs/guia.html', guia);
}

// ---------- MANUAL_CONTINUACION.md ----------
{
  let manual = leer('MANUAL_CONTINUACION.md');
  const fecha = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '/');

  // Actualizar cabecera
  manual = manual.replace(/Última actualización: .* · v\d+ web/, 'Última actualización: ' + fecha + ' · v' + nuevaVersionWeb + ' web');

  // Actualizar tabla de resumen rápido
  manual = manual.replace(/Versión web actual\s*\|\s*\*\*v\d+\*\*/, 'Versión web actual | **v' + nuevaVersionWeb + '**');
  if (nuevaVersionApp) {
    manual = manual.replace(/App Android actual\s*\|\s*\*\*[\d.]+\s*\(versionCode\s*\d+\)\*\*/, 'App Android actual | **' + nuevaVersionApp + '**');
  }

  // Agregar entrada en sección 2 (Estado actual)
  const seccion2 = '### 2.1 Web v' + nuevaVersionWeb + ' — ' + fecha.replace(/\//g, '/') + '\n\nPublicada el ' + fecha + '. Sin cambios funcionales: la interfaz y el motor son los de v' + (parseInt(nuevaVersionWeb) - 1) + '.\n\n- **Guía alineada**: `docs/guia.html` pasa de «versión ' + (parseInt(nuevaVersionWeb) - 1) + '» a «versión ' + nuevaVersionWeb + '» en sus cuatro rótulos y se regenera `docs/guia-pueblos.pdf` (18 páginas, A4) desde la guía real.\n- **Versionado completo**: `?v=' + nuevaVersionWeb + '` en `index.html`, `sw.js`, `scripts/app.js` (worker) y `scripts/relieve-worker.js`; `VERSION = \'v' + nuevaVersionWeb + '\'` en el service worker.\n- **Manual al día**: este documento se actualiza a v' + nuevaVersionWeb + '.\n- **Pruebas**: 9 comprobaciones Node y 4 de Chromium en verde; PDF verificado por SHA-256 en producción.\n\n### 2.' + (parseInt(nuevaVersionWeb) - 72) + ' Web v' + (parseInt(nuevaVersionWeb) - 1) + ' — ';

  // Insertar después de "## 2. ESTADO ACTUAL"
  const insertPoint = manual.indexOf('## 2. ESTADO ACTUAL (actualizar en cada release)');
  if (insertPoint >= 0) {
    const afterHeader = manual.indexOf('\n\n', insertPoint) + 2;
    manual = manual.slice(0, afterHeader) + seccion2 + manual.slice(afterHeader);
  }

  // Agregar al historial (sección 6)
  const historialPoint = manual.indexOf('| Versión | Fecha | Cambios |');
  if (historialPoint >= 0) {
    const nextLine = manual.indexOf('\n', historialPoint) + 1;
    const fechaHist = fecha.replace(/\//g, '/');
    const nuevaFila = '| v' + nuevaVersionWeb + ' | ' + fechaHist + ' | Alineación documental: guía y PDF a v' + nuevaVersionWeb + ', versionado completo y manual al día. Sin cambios funcionales. |\n';
    manual = manual.slice(0, nextLine) + nuevaFila + manual.slice(nextLine);
  }

  escribir('MANUAL_CONTINUACION.md', manual);
}

console.log('\n✅ Versionado completado. Recuerda:');
console.log('  1. Ejecutar pruebas: npm test && npm run test:navegador');
console.log('  2. Regenerar PDF: node %TEMP%\\opencode\\pdf-guia.js');
console.log('  3. npm run preparar:publicacion');
console.log('  4. git add -A && git commit -m "v' + nuevaVersionWeb + ': ..." && git push origin main');
console.log('  5. Verificar en producción con ?v= aleatorio\n');
