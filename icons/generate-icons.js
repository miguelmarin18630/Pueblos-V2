const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

async function generateIcons() {
  const svgPath = path.resolve(__dirname, 'icon-que-pueblo-es.svg');
  const svgContent = fs.readFileSync(svgPath, 'utf8');
  const dataUri = 'data:image/svg+xml;base64,' + Buffer.from(svgContent).toString('base64');

  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setViewportSize({ width: 512, height: 512 });

  const sizes = [
    { name: 'icon-512.png', size: 512 },
    { name: 'icon-192.png', size: 192 },
    { name: 'icon-180.png', size: 180 },
    { name: 'icon-maskable-512.png', size: 512 },
  ];

  for (const { name, size } of sizes) {
    await page.setViewportSize({ width: size, height: size });
    await page.goto(dataUri);
    await page.waitForLoadState('networkidle');
    const screenshot = await page.screenshot({ type: 'png' });
    fs.writeFileSync(path.resolve(__dirname, name), screenshot);
    console.log(`Generado: ${name} (${size}x${size})`);
  }

  await browser.close();
  console.log('¡Todos los iconos generados!');
}

generateIcons().catch(console.error);