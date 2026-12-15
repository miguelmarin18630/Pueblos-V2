/* El código se instala como una unidad. Los datos se guardan por revisión. */
const VERSION = 'v81';
const VERSION_DATOS = 'v71';
const PREFIJO = 'que-pueblo-';
const CACHE_CODIGO = PREFIJO + 'cod-' + VERSION;
const CACHE_DATOS = PREFIJO + 'datos-' + VERSION_DATOS;
const CODIGO = [
    './',
    './index.html',
    './manifest.json',
    './styles/base.css?v=81',
    './styles/portada.css?v=81',
    './styles/layout.css?v=81',
    './styles/camera.css?v=81',
    './styles/ayuda.css?v=81',
    './styles/interfaz.css?v=81',
    './scripts/arranque.js?v=81',
    './scripts/app.js?v=81',
    './scripts/ubicacion.js?v=81',
    './scripts/red.js?v=81',
    './scripts/relieve.js?v=81',
    './scripts/relieve-worker.js?v=81',
    './assets/horizonte.webp',
    './docs/guia.html',
    './docs/guia.html?embed=1',
    './privacidad.html'
];
const OPCIONALES = [
    './docs/guia-pueblos.pdf',
    './icons/icon-180.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png'
];
const DATOS = [
    './data/pueblos.js',
    './data/picos.js',
    './data/relieve.bin'
].map(archivo => archivo + '?v=' + VERSION_DATOS);

const urlDe = (archivo) => new URL(archivo, self.registration.scope).href;
const urlsCodigo = new Set(CODIGO.map(urlDe));
const urlsDatos = new Set(DATOS.map(urlDe));
const urlsOpcionales = new Set(OPCIONALES.map(urlDe));

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_CODIGO);
        await cache.addAll(CODIGO.map((archivo) => new Request(urlDe(archivo), { cache: 'reload' })));
        await Promise.allSettled(OPCIONALES.filter(archivo => !archivo.endsWith(".pdf")).map(archivo => cache.add(urlDe(archivo))));
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const nombres = await caches.keys();
        const propias = nombres.filter((nombre) =>
            /^que-pueblo-(?:cod-|datos-v|datos$)/.test(nombre)
            && nombre !== CACHE_CODIGO && nombre !== CACHE_DATOS
        );
        await Promise.all(propias.map((nombre) => caches.delete(nombre)));
        await self.clients.claim();
    })());
});

async function guardarSiDisponible(cache, request, response) {
    if (response.ok && response.type !== 'opaque') {
        try { await cache.put(request, response.clone()); }
        catch (error) { /* La aplicación informa si el almacenamiento queda incompleto. */ }
    }
    return response;
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;

    if (urlsDatos.has(req.url)) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_DATOS);
            const guardado = await cache.match(req);
            if (guardado && req.cache !== 'reload') return guardado;
            try { return await guardarSiDisponible(cache, req, await fetch(req, { credentials: 'same-origin' })); }
            catch (error) { if (guardado) return guardado; throw error; }
        })());
        return;
    }

    if (req.mode === 'navigate' || urlsCodigo.has(req.url) || urlsOpcionales.has(req.url)) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_CODIGO);
            const url = new URL(req.url);
            const inicio = url.pathname === new URL(self.registration.scope).pathname;
            const key = inicio ? urlDe('./index.html') : req;
            const guardado = await cache.match(key);
            // Mantiene HTML, CSS y motor de la misma versión mientras haya pestañas abiertas.
            if (guardado) return guardado;
            try {
                const respuesta = await fetch(req, { credentials: 'same-origin' });
                if (urlsCodigo.has(req.url) || urlsOpcionales.has(req.url)) return guardarSiDisponible(cache, key, respuesta);
                return respuesta;
            } catch (error) {
                if (req.mode === 'navigate') {
                    return new Response('Esta página todavía no está disponible sin conexión.', {
                        status: 503,
                        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                    });
                }
                throw error;
            }
        })());
    }
});

// Responde a peticiones de versión desde la app
self.addEventListener('message', (event) => {
    if (event.data?.type === 'getVersion' && event.ports?.[0]) {
        event.ports[0].postMessage({ version: VERSION });
    }
});
