'use strict';

const archivos = [
  'index.html', 'privacidad.html', 'sw.js', 'manifest.json', 'robots.txt',
  'sitemap.xml', 'CNAME', '.nojekyll', '.well-known/assetlinks.json',
  'assets/horizonte.webp', 'icon.png', 'og-image.png', 'screenshots/movil.jpg',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'docs/guia.html', 'docs/guia-pueblos.pdf', 'data/LICENCIA-DATOS.md',
  'data/pueblos.js', 'data/picos.js', 'data/relieve.bin',
  'scripts/arranque.js', 'scripts/app.js', 'scripts/ubicacion.js', 'scripts/red.js', 'scripts/relieve.js', 'scripts/relieve-worker.js',
  'styles/base.css', 'styles/portada.css', 'styles/layout.css',
  'styles/camera.css', 'styles/ayuda.css', 'styles/interfaz.css',
];

const permitidos = new Set(archivos);
module.exports = { archivos, archivoPublico: nombre => permitidos.has(nombre) };
