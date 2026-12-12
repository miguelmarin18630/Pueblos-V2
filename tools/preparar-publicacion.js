'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { archivos } = require('./web-publica');

async function preparar() {
  const salida = path.resolve(process.argv[2] || 'dist');
  await fs.mkdir(salida, { recursive: false });
  for (const relative of archivos) {
    const destino = path.join(salida, relative);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.copyFile(path.resolve(__dirname, '..', relative), destino);
  }
  console.log(`Web preparada en ${salida} (${archivos.length} archivos)`);
}

preparar().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
