'use strict';

export const archivos = [
  'index.html', 'privacidad.html', 'sw.js', 'manifest.json', 'robots.txt',
  'sitemap.xml', 'CNAME', '.nojekyll', '.well-known/assetlinks.json',
  'assets/horizonte.webp', 'icon.png', 'og-image.png', 'screenshots/movil.jpg',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'docs/guia.html', 'docs/guia-pueblos.pdf', 'data/LICENCIA-DATOS.md',
  'data/pueblos.js', 'data/picos.js', 'data/relieve.bin',
  'scripts/app.js', 'scripts/arranque.js', 'scripts/ubicacion.js', 'scripts/red.js', 'scripts/relieve.js', 'scripts/relieve-worker.js',
  'scripts/modules/geometry.js', 'scripts/modules/storage.js', 'scripts/modules/compass.js', 'scripts/modules/calibration.js', 'scripts/modules/relief.js', 'scripts/modules/network.js', 'scripts/modules/labels.js', 'scripts/modules/search.js', 'scripts/modules/peaks.js', 'scripts/modules/navigation.js', 'scripts/modules/camera.js', 'scripts/modules/camera-helpers.js', 'scripts/modules/ui-helpers.js', 'scripts/modules/ui.js', 'scripts/modules/state.js', 'scripts/modules/declination.js', 'scripts/modules/data.js', 'scripts/modules/data-helpers.js', 'scripts/modules/places.js', 'scripts/modules/android-helpers.js',
  'styles/base.css', 'styles/portada.css', 'styles/layout.css',
  'styles/camera.css', 'styles/ayuda.css', 'styles/interfaz.css',
];

const permitidos = new Set(archivos);
export function archivoPublico(nombre) { return permitidos.has(nombre); }