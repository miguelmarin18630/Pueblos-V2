'use strict';
const fs = require('fs');
const raiz = 'C:/Proyectos/Pueblos/01_WEB_ACTUAL/Pueblos';
function cambiar(ruta, pares) {
  let s = fs.readFileSync(ruta, 'utf8'); const antes = s;
  for (const [a, b] of pares) s = s.split(a).join(b);
  if (s === antes) { console.log('sin cambios: ' + ruta.split('/').pop()); return; }
  fs.writeFileSync(ruta, s, 'utf8'); console.log('actualizado: ' + ruta.split('/').pop());
}
cambiar(raiz + '/index.html', [['?v=74', '?v=75']]);
cambiar(raiz + '/sw.js', [["const VERSION = 'v74'", "const VERSION = 'v75'"], ['?v=74', '?v=75']]);
cambiar(raiz + '/scripts/app.js', [['?v=74', '?v=75']]);
cambiar(raiz + '/scripts/relieve-worker.js', [['?v=74', '?v=75']]);
cambiar(raiz + '/docs/guia.html', [['versión 74', 'versión 75'], ['· v74 ·', '· v75 ·']]);