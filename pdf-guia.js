'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

async function generarPDF() {
  const raiz = 'C:/Proyectos/Pueblos/01_WEB_ACTUAL/Pueblos';
  const guiaUrl = 'file://' + path.join(raiz, 'docs/guia.html').replace(/\\/g, '/');
  const salida = path.join(process.env.TEMP, 'opencode', 'guia-raw.pdf');

  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({
    viewport: { width: 900, height: 1200 }
  });
  const page = await context.newPage();
  await page.goto(guiaUrl, { waitUntil: 'networkidle' });
  await page.emulateMedia({ media: 'print' });
  await page.pdf({
    path: salida,
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' }
  });
  await browser.close();
  console.log('PDF generado:', salida);
}

generarPDF().catch(e => { console.error(e); process.exit(1); });
