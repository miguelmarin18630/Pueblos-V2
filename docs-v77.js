'use strict';
const fs = require('fs');
const raiz = 'C:/Proyectos/Pueblos/01_WEB_ACTUAL/Pueblos';
function cambiar(ruta, pares) {
  let s = fs.readFileSync(ruta, 'utf8'); const antes = s;
  for (const [a, b] of pares) s = s.split(a).join(b);
  if (s === antes) { console.log('sin cambios: ' + ruta.split('/').pop()); return; }
  fs.writeFileSync(ruta, s, 'utf8'); console.log('actualizado: ' + ruta.split('/').pop());
}
cambiar(raiz + '/index.html', [['?v=76', '?v=77']]);
cambiar(raiz + '/sw.js', [["const VERSION = 'v76'", "const VERSION = 'v77'"], ['?v=76', '?v=77']]);
cambiar(raiz + '/scripts/app.js', [['?v=76', '?v=77']]);
cambiar(raiz + '/scripts/relieve-worker.js', [['?v=76', '?v=77']]);
cambiar(raiz + '/docs/guia.html', [['versión 76', 'versión 77'], ['· v76 ·', '· v77 ·']]);
