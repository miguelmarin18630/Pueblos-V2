'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function cargar(archivo, extras) {
  const script = fs.readFileSync(path.join(__dirname, '../scripts/', archivo), 'utf8');
  return vm.runInNewContext(script + '\n({ ' + extras.funciones.join(',') + ' })', {
    setTimeout, clearTimeout, AbortController, DOMException, ...extras.entorno,
  });
}

test('el plazo de red sigue activo mientras el cuerpo está pendiente', async () => {
  const { fetchT } = cargar('red.js', {
    funciones: ['fetchT'],
    entorno: {
      fetch: async (_url, { signal }) => ({
        ok: true,
        text: () => new Promise((_res, rechazar) => {
          signal.addEventListener('abort', () => rechazar(new DOMException('Cancelado', 'AbortError')), { once: true });
        }),
      }),
    },
  });
  await assert.rejects(fetchT('/datos', {}, 20, r => r.text()), { name: 'AbortError' });
});

test('la retirada del intento provisional de GPS limpia el seguimiento una vez', async () => {
  const limpiados = [];
  let respuesta = null;
  const control = new AbortController();
  const { pedirPosWatch } = cargar('ubicacion.js', {
    funciones: ['pedirPosWatch'],
    entorno: {
      navigator: {
        geolocation: {
          watchPosition(fn) { respuesta = fn; return 0; },
          clearWatch(id) { limpiados.push(id); },
        },
      },
    },
  });
  const pendiente = pedirPosWatch({}, 150, control.signal);
  control.abort();
  assert.equal((await pendiente).error.code, 0);
  respuesta({ coords: { latitude: 37, longitude: -3 } });
  assert.deepEqual(limpiados, [0]);
});
