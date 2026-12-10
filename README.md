# ¿Qué pueblo es?

Visor topográfico para identificar pueblos y cumbres en España. Apunta con la cámara del móvil o busca por nombre y elige un origen para consultar la distancia y el rumbo.

[Web publicada](https://pueblos.marinweb.org/) · [Guía de uso](docs/guia.html) · [Privacidad](privacidad.html)

## Abrir la web

Con Node.js 22 o superior, ejecuta `npm start` y abre [http://localhost:3000](http://localhost:3000). El servidor de desarrollo sirve únicamente los archivos de la web. El sitio funciona también en un alojamiento estático y no requiere compilación del JavaScript.

Para probar sensores y el modo sin conexión **en un móvil**, usa un alojamiento de prueba con HTTPS. En el ordenador puedes usar `localhost`. Una dirección IP de la red local servida por HTTP no equivale a `localhost` para el navegador del móvil.

## Explorar

- **Abrir visor.** Inicia la ubicación y la cámara. La mira y la flecha se muestran cuando llega un rumbo válido. Desde el visor se puede calibrar, elegir el tipo de lugar, ajustar el alcance, alternar el relieve y capturar la vista.
- **Buscar un lugar.** Consulta el catálogo sin pedir permisos. Puedes elegir un pueblo de origen o pulsar «Usar GPS». «Ver dirección» muestra el rumbo cardinal y la distancia. «Abrir en visor» enlaza el destino con la flecha.
- **Sin conexión.** Guarda explícitamente las localidades, las cumbres y el relieve. El diálogo confirma cuántos archivos se guardaron. La disponibilidad depende del almacenamiento del navegador. La primera descarga necesita conexión.
- **Mis lugares.** Añade un lugar por rumbo y distancia. Exporta una copia JSON o revisa los lugares nuevos antes de importar. Puedes borrar tus lugares desde ese diálogo y borrar la última ubicación guardada desde «Ajustes y herramientas».

## Estructura

| Ruta | Función |
|---|---|
| `index.html`, `styles/` | Portada, visor y diálogos |
| `scripts/app.js` | Estado y controles del visor, fuentes geográficas, búsqueda y persistencia |
| `scripts/relieve.js`, `scripts/relieve-worker.js` | Lectura del relieve y decodificación fuera del hilo de interfaz |
| `data/` | Catálogos de OpenStreetMap, malla de Copernicus y atribuciones |
| `sw.js`, `manifest.json` | Aplicación instalable, caché coherente y uso sin conexión |
| `privacidad.html`, `docs/guia.html` | Política y manual de uso |
| `server.js`, `tools/web-publica.js` | Servidor local y listado de archivos públicos |
| `tests/` | Pruebas estáticas, cálculos, simulaciones y navegador |
| `tools/generar-relieve.py` | Generador de relieve con NumPy y Rasterio |

Los catálogos parseados y los lugares del usuario se almacenan en IndexedDB. El relieve, los catálogos descargados y la aplicación se pueden guardar en Cache Storage. Si faltan elevaciones locales se consultan únicamente las coordenadas pendientes con Open‑Meteo. Los espejos públicos de Overpass se consultan uno a uno. Consulta las condiciones de ambos servicios si cambias la frecuencia o el ámbito de las peticiones.

## Pruebas y publicación

```sh
npm ci
npm test
npx playwright install chromium
npm run test:navegador
npm run preparar:publicacion
```

Para usar un Chromium existente, define `CHROME_PATH` con su ruta. La suite de navegador simula sensores, bloquea conexiones externas y comprueba búsqueda, permisos, caché y datos guardados. La ejecución en dispositivos físicos sigue siendo necesaria para validar sensores reales.

El flujo de GitHub Actions prepara un artefacto con los archivos de `dist/`. Para publicar en GitHub Pages, usa ese artefacto con un flujo de despliegue de Pages en lugar de servir todo el repositorio. La preparación y las comprobaciones pueden ejecutarse en local sin publicar. Cambia la versión del service worker y las referencias de código con `?v=` de forma coordinada. Actualiza `VERSION_DATOS` en la aplicación y el service worker cuando cambien los catálogos o el relieve. Los clientes del service worker se actualizan cuando se cierran las pestañas de la versión anterior.

## Android

La aplicación web se puede instalar desde un navegador compatible. El [APK 1.6.5](https://github.com/miguelmarin18630/Pueblos-V2/releases/download/v1.6.5/Pueblos-V2-1.6.5.apk) carga la web pública dentro de su WebView. El código nativo, la firma y el empaquetado viven en el proyecto Android. Para verificar una versión nueva de la web en el APK hace falta una compilación de prueba que apunte al alojamiento correspondiente.

## Créditos

- Localidades y cumbres de [OpenStreetMap](https://www.openstreetmap.org/copyright), bajo ODbL 1.0.
- Relieve incluido de Copernicus DEM GLO‑90 y elevaciones complementarias de [Open‑Meteo](https://open-meteo.com/).
- [Fuentes y licencias detalladas](data/LICENCIA-DATOS.md).
