'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const path = require('node:path');
const { archivoPublico } = require('./tools/web-publica');

const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.pdf': 'application/pdf', '.bin': 'application/octet-stream',
  '.md': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "worker-src 'self'", "frame-src 'self'", "object-src 'none'",
    "frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'",
    "connect-src 'self' https://api.open-meteo.com https://overpass.private.coffee https://overpass-api.de",
  ].join('; '));
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const url = new URL(req.url, 'http://localhost');
    const nombre = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (!archivoPublico(nombre)) { res.writeHead(404).end(); return; }
    const archivo = path.join(__dirname, nombre);
    const stats = await fs.stat(archivo);
    if (!stats.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, {
      'Content-Length': stats.size,
      'Content-Type': tipos[path.extname(nombre)] || 'application/octet-stream',
      'Cache-Control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(archivo).on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    if (res.headersSent) res.destroy();
    else res.writeHead(error instanceof URIError ? 400 : 404).end();
  }
});

const puerto = process.env.PORT === undefined ? 3000 : Number(process.env.PORT);
const host = process.env.HOST || '0.0.0.0';
server.listen(puerto, host, () => {
  console.log(`Pueblos‑V2 en http://${host}:${server.address().port}`);
});
