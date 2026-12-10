# MANUAL DE CONTINUACIÓN — «¿Qué pueblo es?»

> **Este manual es obligatorio y vivo.** Cualquier IA que retome el proyecto debe leerlo
> entero y **actualizar la sección 2 (Estado actual) cada vez que se publique un cambio**.
> Última actualización: **10 de diciembre de 2026 · v72 web (`fb4afdc`) · app 1.6.7**.

---

## 0. Resumen rápido

| Dato | Valor |
| --- | --- |
| Proyecto | PWA + APK «¿Qué pueblo es?» |
| Web publicada | https://pueblos.marinweb.org |
| Repo web | `C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos` |
| Remoto | https://github.com/miguelmarin18630/Pueblos-V2.git (`main`) |
| Versión web actual | **v72** (commit `fb4afdc`, `VERSION_DATOS = 'v71'`, en producción) |
| App Android actual | **1.6.7** (versionCode **14**) |
| Proyecto Android | `C:\Proyectos\Pueblos\03_PROYECTO_ANDROID\Pueblos-Android` |
| Ficha y datos Play | `C:\Proyectos\Pueblos\08_GOOGLE_PLAY` |
| Paquete Play | `C:\Proyectos\Pueblos\Pueblos-Google-Play-1.6.6.zip` |
| Guía | `docs/guia.html` + `docs/guia-pueblos.pdf` (pendiente subir texto de v71 → v72/v73) |

---

## 1. Reglas eternas (no cambian con la versión)

### 1.1 Ubicaciones y archivos clave

- Repo web: `C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos` (rama `main`).
- `index.html`: todas las referencias `?v=N` de CSS y JS (`ubicacion.js`, `red.js`, `relieve.js`, `app.js`).
- `sw.js`: `const VERSION = 'vN'`, `const VERSION_DATOS = 'vM'` y las `?v=N` de `CODIGO`.
- `scripts/app.js`: motor y UI dentro de un **IIFE**, apoyado por `ubicacion.js`, `red.js`, `relieve.js` y `relieve-worker.js` (`relieve-worker.js?v=N`).
- `styles/`: `base.css`, `portada.css`, `layout.css`, `camera.css`, `ayuda.css`, `interfaz.css`.
- `tools/web-publica.js` y `tools/preparar-publicacion.js`: lista blanca de archivos públicos y empaquetado de `dist/`.
- `docs/guia.html` y `docs/guia-pueblos.pdf`: guía de usuario.
- `privacidad.html`: política publicada (copia en `08_GOOGLE_PLAY/04_PRIVACIDAD`).
- Proyecto Android: `03_PROYECTO_ANDROID\Pueblos-Android`.
- Ficha Play: `08_GOOGLE_PLAY` (`LEEME.md`, `CHECKLIST.md`, `01_APP`, `03_FICHA`, ...).

### 1.2 Versionado (obligatorio en cada cambio web)

1. **Sube siempre N+1.** Nunca publiques dos cambios con la misma versión.
2. Cambia solo la versión de código (`?v=N`), no otros textos que contengan una «v» (y actualiza `VERSION_DATOS` solo cuando cambien `data/pueblos.js`, `data/picos.js` o `data/relieve.bin`):
   - `index.html`: `?v=N-1` → `?v=N`.
   - `sw.js`: `const VERSION = 'vN-1'` → `'vN'` y `?v=N-1` → `?v=N`.
   - `scripts/app.js`: referencia a `scripts/relieve-worker.js?v=N`.
   - `docs/guia.html`: `versión N-1` → `versión N` y `· vN-1 ·` → `· vN ·`.
   - `MANUAL_CONTINUACION.md`: sección 2, historial y cabecera.
3. Regenera el PDF: `node %TEMP%\opencode\pdf-guia.js`.
   - Si falla la primera vez por `networkidle0`, **reinténtalo**.
   - El PDF de producción debe ser **idéntico byte a byte** al local (SHA-256).
4. Regenera el paquete de Play (ver 1.6) si cambia el APK/AAB o la ficha.
5. Pasa **todas** las pruebas y prepara `dist/` (ver 1.3).
6. `git add -A`, commit `vN: descripción breve`, `git push origin main`.
   - Confirma con `git rev-parse HEAD` y `git rev-parse origin/main` (deben coincidir) y verifica que GitHub Actions (`Verificar la web` y `pages build and deployment`) termina en verde.
7. Espera ~50 s y verifica en producción con un `?v=` aleatorio para saltar caché:
   - `sw.js` con `VERSION = 'vN'`.
   - `index.html` con `?v=N`.
   - El texto nuevo en `app.js` / `guia.html`.
   - SHA-256 del PDF igual al local.

### 1.3 Pruebas obligatorias antes de publicar

Desde la raíz del repo web (Node.js >= 22):

```sh
npm test                    # 8 suites (estatico, busqueda, rumbo, vista, declinacion, calibracion, relieve, servicios)
npm run test:navegador      # 4 pruebas en Chromium con Playwright (sensores simulados, foco, caché offline, JSON)
npm run preparar:publicacion
```

- También sigue disponible `node --check scripts/app.js` (y los restantes `scripts/*.js`).
- Si algo falla, **se arregla antes de subir**.
- Para usar un Chromium ya instalado en local con Playwright, define `CHROME_PATH`.

### 1.4 Diseño y código (no romper)

- `app.js` va en un IIFE. Para medir, usa el DOM; no modifiques sus variables internas desde fuera.
- El aviso «Pon el móvil en vertical» usa `screen.orientation`, **no** media queries.
- `DeviceOrientationEvent.requestPermission()` **solo en iOS**. Chrome Android lo expone y devuelve `denied`.
- `entornoCamara()` distingue: `app` (WebView Android), `instalada` (PWA sin barra), `dentro` (otra app) y `navegador`.
- `estadoPermisoCamara()` distingue `denied` (Chrome bloquea) de `granted` (Android bloquea la cámara a Chrome).
- Al volver a la página (`visibilitychange`) la cámara se reintenta sola; el arranque del visor mantiene una sola sesión activa y limpia seguimientos al cancelar o salir.
- La búsqueda con **Relieve** usa el **mismo horizonte por rayos de 2,5°** que el panorama de la cámara (`buscarVisible`, `rayoHorizonte`, `horizonteH0`, escalera `DS`) y cubre los 80 km en todas direcciones (incluido este/oeste).
- `#invPanel` va dentro del flujo del panel, debajo de `#estado`, nunca flotando.
- `#bar` mantiene el selector segmentado de 3 vías (`Pueblos`, `+ Aldeas`, `⛰ Picos`), `🎯 Calibrar` y `⋯ Más`.
- `#visorResultado` va fijo sobre la barra inferior (`#bar`) y oculta en `buscando` y `calibrando`, mostrando el nombre una sola vez en `#mejor`, botón `🎯 Ajustar` y fila de detalle en `#lista`.
- `#cal` es una barra inferior compacta con ajuste en vivo (`#calVivoRange`, `−1°/+1°`) y acceso plegable a los 5 métodos (`#calMetodos`).
- `#capturar` va a la derecha debajo de `#zoom`, visible solo con cámara activa (`body.on`) y oculto con el panel plegado (`main.plegado`).
- Los datos de catálogos (`VERSION_DATOS`) y el código (`VERSION`) se versionan de forma separada en `sw.js` e IndexedDB, limpiando únicamente las cachés de `que-pueblo-`.
- La app no carga fuentes ni recursos de Google Fonts en tiempo de ejecución (100% autocontenida salvo Open-Meteo y Overpass cuando el usuario los requiere).

### 1.5 Captura de la vista (regla de v65, JPEG desde v69)

- El botón **📷 Foto** (`#capturar`) compone un `<canvas>` con:
  frame de `#cam` (object-fit cover), silueta `#sil` si está visible y etiquetas
  `#etq > .et` redibujadas con su texto y color, guardando JPEG (calidad 0,92).
- **App Android (WebView):** llama a `AndroidApp.guardarImagen(base64, nombre)`.
  El puente Java escribe el JPEG en `Pictures/Screenshots` con **MediaStore** (API 29+),
  sin permisos de almacenamiento y sin diálogos.
- **Navegador / PWA:** descarga directamente en **Descargas** con `<a download>`, sin diálogos (`showSaveFilePicker` prohibido).
- `guardarImagen` debe conservar `@JavascriptInterface` (R8).

### 1.6 Paquete de Play

- Copia `08_GOOGLE_PLAY` a `%TEMP%\opencode\play-pkg-<versión>\Pueblos-Google-Play-<versión>`.
- **Borra** `05_CLAVES` y `01_APP\anteriores`.
- Comprime a `C:\Proyectos\Pueblos\Pueblos-Google-Play-<versión>.zip`.
- El ZIP **no** se sube a Play; se sube el `.aab` de `01_APP`.

### 1.7 Seguridad

- **Nunca** escribas tokens, contraseñas, `x-access-token` ni claves en el chat o en el código.
- El paquete de Play nunca debe contener `05_CLAVES` ni `01_APP\anteriores`.
- La clave de subida está en `08_GOOGLE_PLAY\05_CLAVES\android.keystore` (alias `pueblos`).

### 1.8 Acceso privado (Opción 4, preparada en v66)

- Código: `C:\Proyectos\Pueblos\09_ACCESO_PRIVADO\worker.js` (Cloudflare Worker).
- Activación pendiente: cuenta Cloudflare, DNS de `marinweb.org` y ruta con `ACCESS_TOKEN`.

---

## 2. ESTADO ACTUAL (actualizar en cada release)

### 2.1 Web v72 — commits `157a3df` y `fb4afdc`

Publicada en GitHub (`main`) y desplegada en `https://pueblos.marinweb.org/` el 10/12/2026.

Cambios frente a v71:

- **Portada a 320 px (`styles/portada.css`)**: corregido el desbordamiento horizontal en pantallas estrechas.
- **Catálogos en caché (`VERSION_DATOS = 'v71'`)**: se conserva la revisión `v71` de los catálogos descargados sin forzar su re-descarga al subir la web a `v72`.
- **Worker de relieve (`scripts/relieve-worker.js?v=72`)** y verificación automática en GitHub Actions (`.github/workflows/verificar.yml`): ejecuta `npm test`, `npm run test:navegador` (Playwright) y `npm run preparar:publicacion`, subiendo el artefacto estático `pueblos-web`.
- **Pendiente detectado en la auditoría de v72**: `docs/guia.html` y `docs/guia-pueblos.pdf` siguen marcando `v71` y `README.md` todavía enlaza el APK `1.6.5` (y omite `ubicacion.js` y `red.js` en la tabla).

Pruebas: **9 suites/comprobaciones Node.js y 4 pruebas Playwright en Chromium en verde** (en local y en GitHub Actions `fb4afdc`). Open-Meteo respondió bien en vivo; los espejos de Overpass no devolvieron datos útiles en esa verificación.

### 2.2 Web v71 — commit `72ee4eb`

Publicada en GitHub (`main`) el 10/12/2026 (`VERSION_DATOS = 'v71'`).

Cambios frente a v70:

- **Rediseño de portada, visor y búsqueda**: portada con ilustración `assets/horizonte.webp`, navegación superior (*Mis lugares*, *Guía*, *Sin conexión*) y dos acciones principales (*Abrir visor* y *Buscar un lugar*), eliminando la carga externa de Google Fonts.
- **Búsqueda sin cámara**: consulta del catálogo de toda España con selector de pueblo de origen o GPS, filtro por tipo, botón *Ver dirección* y *Abrir en visor* (con espera de lectura fiable de brújula para la flecha); foco de teclado atrapado y restaurado en diálogos; conservación de selección ante resultados tardíos y adaptación a pantallas bajas.
- **Sensores y rendimiento**: sesión única en el arranque del visor con limpieza de watchers al cancelar o salir; indicador que distingue posición actual, guardada o elegida a mano; filtro geográfico de 80 km corregido en ejes este/oeste; decodificación del relieve en Web Worker (`scripts/relieve-worker.js`); consultas remotas solo para puntos faltantes y timeout que cubre la lectura completa.
- **Modo sin conexión y datos personales**: diálogo *Sin conexión* con progreso de descarga de localidades, cumbres y relieve; caché por versión (`que-pueblo-cod-vN` / `que-pueblo-datos-vM`) y guía disponible offline; exportación/importación JSON validada y sin duplicados en *Mis lugares* con transacción IndexedDB; botón para borrar última ubicación guardada; nueva suite `tests/servicios.js`, `tests/navegador.js`, `server.js` con CSP y `tools/preparar-publicacion.js`; actualización de `docs/guia.html`, `docs/guia-pueblos.pdf`, `privacidad.html` y `screenshots/movil.jpg`.

### 2.3 Web v70 — commit `9e6774a`

Publicada el 09/12/2026: rediseño de HUD minimalista en cámara, calibración compacta en vivo (`#calVivoRange`), eliminación de nombre duplicado en `#visorResultado` y ocultación de `#capturar` al plegar el panel.

### 2.4 Web v69 — commit `e4a9764` (y App Android 1.6.7)

Publicada el 19/11/2026: captura en formato JPEG (calidad 0,92) tanto en web/PWA como en App Android **1.6.7** (versionCode 14) vía `AndroidApp.guardarImagen`.

### 2.5 Pendientes

- **Sincronizar `C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos` con `origin/main`** (`git pull origin main`).
- **Cerrar pequeños desfases de documentación en la próxima subida (v73)**:
  - Actualizar `docs/guia.html` de `versión 71` → `versión 73` y regenerar `docs/guia-pueblos.pdf` (`node %TEMP%\opencode\pdf-guia.js`).
  - Actualizar en `README.md` el enlace del APK (`1.6.5` → `1.6.7`) y añadir `scripts/ubicacion.js` y `scripts/red.js` a la tabla de estructura.
  - Subir `?v=73` en `index.html`, `sw.js` (`VERSION = 'v73'`) y `scripts/app.js` (`relieve-worker.js?v=73`).
- **Pruebas en teléfonos físicos**: comprobar precisión real de cámara, GPS y brújula en Safari (iPhone) y en el APK Android `1.6.7`.
- **Verificar Overpass en vivo**: repetir prueba cuando los espejos (`overpass.private.coffee` / `overpass-api.de`) respondan con datos útiles.
- **Google Play**: subir el AAB `1.6.7` y regenerar el ZIP de Play sin `05_CLAVES` ni `01_APP\anteriores`.
- **Activar el acceso privado (Opción 4)** y **borrar el repo antiguo** `laotra18630-cmd/Pueblos-V2`.

---

## 3. Cómo publicar una nueva versión web (v73 en adelante)

1. Edita el código, la guía y las pruebas.
2. Actualiza `?v=73` en `index.html`, `sw.js` (`VERSION = 'v73'`), `scripts/app.js` (`relieve-worker.js?v=73`) y `docs/guia.html` (`versión 73`, `· v73 ·`).
3. Ejecuta `node %TEMP%\opencode\pdf-guia.js` (reintenta si falla).
4. Pasa `npm test`, `npm run test:navegador` y `npm run preparar:publicacion`.
5. Regenera el ZIP de Play si cambió el AAB/APK o los documentos de Play.
6. `git add -A`, `git commit -m "v73: ..."`, `git push origin main`.
7. Verifica GitHub Actions y producción (`pueblos.marinweb.org/sw.js` e `index.html`).
8. **Actualiza la sección 2 de este manual** con la versión, el commit y los cambios.

---

## 4. Script de versión (plantilla para v73)

```js
'use strict';
const fs = require('fs');
const raiz = 'C:/Proyectos/Pueblos/01_WEB_ACTUAL/Pueblos';
function cambiar(ruta, pares) {
  let s = fs.readFileSync(ruta, 'utf8'); const antes = s;
  for (const [a, b] of pares) s = s.split(a).join(b);
  if (s === antes) { console.log('sin cambios: ' + ruta.split('/').pop()); return; }
  fs.writeFileSync(ruta, s, 'utf8'); console.log('actualizado: ' + ruta.split('/').pop());
}
cambiar(raiz + '/index.html', [['?v=72', '?v=73']]);
cambiar(raiz + '/sw.js', [["const VERSION = 'v72'", "const VERSION = 'v73'"], ['?v=72', '?v=73']]);
cambiar(raiz + '/scripts/app.js', [['?v=72', '?v=73']]);
cambiar(raiz + '/docs/guia.html', [['versión 71', 'versión 73'], ['· v71 ·', '· v73 ·']]);
```

---

## 5. Cómo compilar la app Android (solo si cambia código nativo)

La app es un **WebView propio** (`LauncherActivity`), no una TWA pura: por eso puede
exponer `AndroidApp` y guardar en la galería.

```powershell
cd C:\Proyectos\Pueblos\03_PROYECTO_ANDROID\Pueblos-Android
$env:JAVA_HOME='C:\Users\Migue\.jdks\jbr-21.0.11'   # JDK 21
$env:Path="$env:JAVA_HOME\bin;$env:Path"
.\gradlew.bat assembleRelease
.\gradlew.bat bundleRelease
```

- **No uses** el JBR de Android Studio si es Java 25: Gradle 8.11.1 falla con «Unsupported class file major version 69».
- Sube `versionCode` y `versionName` en `app/build.gradle` en cada compilación que se suba a Play.

---

## 6. Historial de versiones

| Versión | Fecha | Cambios |
| --- | --- | --- |
| v65 | 2026-11-18 | Capturar guarda sin diálogos (MediaStore en app y Descargas en web). |
| v66 | 2026-11-18 | Privacidad por enlace: `noindex, nofollow` + `robots.txt`. |
| v67 | 2026-11-19 | Línea del horizonte en gris si no es fiable y amarilla si lo es. |
| v68 | 2026-11-19 | Botones zoom/captura más arriba + recuperar cámara tras capturar. |
| v69 | 2026-11-19 | Captura en JPG (web + app). App 1.6.7. |
| v70 | 2026-12-09 | Rediseño HUD de cámara, calibración compacta en vivo y guía v70. |
| v71 | 2026-12-10 | Rediseño completo de portada/visor/búsqueda sin cámara, modo Sin conexión, Web Worker de relieve, JSON Mis lugares, `VERSION_DATOS`, suite Playwright y guía v71 (`72ee4eb`). |
| v72 | 2026-12-10 | Corrección de desbordamiento en portada a 320 px, conservación de catálogos descargados (`VERSION_DATOS = 'v71'`) y CI automático en GitHub Actions (`fb4afdc`). |

---

## 7. Regla de mantenimiento de este manual

Cada vez que se publique un cambio (web o Android):

1. Actualiza la cabecera (fecha, versión, commit).
2. Reescribe la sección **2. Estado actual** con los cambios reales.
3. Añade una fila al **historial** (sección 6).
4. Mueve a **Pendientes** lo que quede por hacer y tacha lo resuelto.
