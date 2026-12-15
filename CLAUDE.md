# MANUAL DE CONTINUACIÓN — «¿Qué pueblo es?»

> **Este manual es obligatorio y vivo.** Cualquier IA que retome el proyecto debe leerlo
> entero y **actualizar la sección 2 (Estado actual) cada vez que se publique un cambio**.
> Última actualización: **15 de diciembre de 2026 · v82 web · app 1.6.8**.

---

## 0. Resumen rápido

| Dato | Valor |
| --- | --- |
| Proyecto | PWA + APK «¿Qué pueblo es?» |
| Web publicada | https://pueblos.marinweb.org |
| Repo web | `C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos` |
| Remoto | https://github.com/miguelmarin18630/Pueblos-V2.git (`main`) |
| Versión web actual | **v82** (v76 círculo fijo, historial, copiloto, enlaces compartidos y CSP; v77 datos del punto y decoración temporal; v78 identificación, calibración, cumbres, compartir y accesibilidad; v79 calibración guardada permite identificar con precisión mala, tarjeta reapertura con botón; v80 elimina botón Ajustar de tarjeta, usa solo Calibrar en barra inferior; v81 bocadillo más compacto con flexbox; v82 elimina bocadillo duplicado en identificación exitosa, info en tarjeta inferior centrada) |
| App Android actual | **1.6.8** (versionCode **15**) |
| Proyecto Android | `C:\Proyectos\Pueblos\03_PROYECTO_ANDROID\Pueblos-Android` |
| Ficha y datos Play | `C:\Proyectos\Pueblos\08_GOOGLE_PLAY` |
| Paquete Play | `C:\Proyectos\Pueblos\Pueblos-Google-Play-1.6.6.zip` |
| Guía | `docs/guia.html` + `docs/guia-pueblos.pdf` |

---

## 1. Reglas eternas (no cambian con la versión)

### 1.1 Ubicaciones y archivos clave

- Repo web: `C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos` (rama `main`).
- `index.html`: todas las referencias `?v=N` de CSS y `scripts/app.js`.
- `sw.js`: `const VERSION = 'vN'` y las `?v=N` de `CODIGO`.
- `scripts/app.js`: motor dentro de un **IIFE**. No tocar variables internas desde fuera.
- `styles/camera.css`: barra inferior, tarjeta del visor, zoom, foco, captura y panel.
- `docs/guia.html` y `docs/guia-pueblos.pdf`: guía de usuario.
- `privacidad.html`: política publicada (copia en `08_GOOGLE_PLAY/04_PRIVACIDAD`).
- Proyecto Android: `03_PROYECTO_ANDROID\Pueblos-Android`.
- Ficha Play: `08_GOOGLE_PLAY` (`LEEME.md`, `CHECKLIST.md`, `01_APP`, `03_FICHA`, ...).

### 1.2 Versionado (obligatorio en cada cambio web)

1. **Sube siempre N+1.** Nunca publiques dos cambios con la misma versión.
2. Usa un script de Node en `%TEMP%\opencode\docs-vN.js`. **No uses PowerShell en línea**:
   las comillas y los acentos se rompen.
3. Cambia solo la versión, no otros textos que contengan una «v»:
   - `index.html`: `?v=N-1` → `?v=N`.
   - `sw.js`: `const VERSION = 'vN-1'` → `'vN'` y `?v=N-1` → `?v=N`.
   - `scripts/app.js` (referencia al worker `scripts/relieve-worker.js?v=N`) y
     `scripts/relieve-worker.js` (`importScripts("relieve.js?v=N")`).
   - `docs/guia.html`: `versión N-1` → `versión N` y `· vN-1 ·` → `· vN ·`.
   - `MANUAL_CONTINUACION.md`: sección 2 y cabecera.
   - `node tests/estatico.js` exige que **todos los `?v=N`** del HTML, del worker y del
     motor sean el mismo número.
4. Regenera el PDF de la guía (ver 4.1):
   - `node %TEMP%\opencode\pdf-guia.js` genera el PDF con Playwright.
   - Optimízalo después con PyMuPDF (portada a JPEG, `subset_fonts`, `deflate`).
   - **No uses `rewrite_images`**: rompe los emojis Type3 y salen huecos.
   - El PDF de producción debe ser **idéntico byte a byte** al local (SHA-256).
5. Regenera el paquete de Play (ver 1.6).
6. Pasa **todas** las pruebas (ver 1.3).
7. `git add -A`, commit `vN: descripción breve`, `git push origin main`.
   - Git puede mostrar `NativeCommandError` aunque el push funcione. Confirma con
     `git rev-parse HEAD` y `git rev-parse origin/main` (deben coincidir).
8. Espera ~50 s y verifica en producción con un `?v=` aleatorio para saltar caché:
   - `sw.js` con `VERSION = 'vN'`.
   - `index.html` con `?v=N`.
   - El texto nuevo en `app.js` / `guia.html`.
   - SHA-256 del PDF igual al local.

### 1.3 Pruebas obligatorias antes de publicar

Desde la raíz del repo web:

```
npm ci
npm test                     → 9 pruebas Node (estatico, busqueda, rumbo, vista,
                               declinacion, calibracion, relieve, servicios)
npx playwright install chromium
npm run test:navegador       → 9 pruebas Chromium
npm run preparar:publicacion → genera dist/ y comprueba el listado público
```

- Si algo falla, **se arregla antes de subir**.
- `tests/humo.js` no se ejecuta aquí: requiere `puppeteer-core` instalado en la raíz.
- Tras cambiar `app.js`, comprueba también `node --check scripts/app.js`.

### 1.4 Diseño y código (no romper)

- `app.js` va en un IIFE. Para medir, usa el DOM por CDP; no modifiques sus variables.
- El aviso «Pon el móvil en vertical» usa `screen.orientation`, **no** media queries.
- `DeviceOrientationEvent.requestPermission()` **solo en iOS**. Chrome Android lo expone
  y devuelve `denied`.
- `entornoCamara()` distingue: `app` (WebView Android), `instalada` (PWA sin barra),
  `dentro` (otra app) y `navegador`.
- `estadoPermisoCamara()` distingue `denied` (Chrome bloquea) de `granted` (Android
  bloquea la cámara a Chrome).
- Al volver a la página (`visibilitychange`) la cámara se reintenta sola.
- La búsqueda con **Relieve** usa el **mismo horizonte por rayos de 2,5°** que el panorama
  de la cámara (`buscarVisible`, `rayoHorizonte`, `horizonteH0`, escalera `DS`).
  **No** vuelvas a muestrear cada 1,5 km: se colaban pueblos tapados.
- `#invPanel` va dentro del flujo del panel, debajo de `#estado`, nunca flotando.
- `#bar` mantiene el selector segmentado de 3 vías (`Pueblos`, `+ Aldeas`, `⛰ Picos`),
  `🎯 Calibrar` y `⋯ Más` (`#masSheet`: `Alcance máximo`, `Ocultar tras montañas`,
  `Añadir un lugar`, `Sin conexión`, `Guía e instrucciones`).
- **Portada y búsqueda (v71)**: `#inicio` es la portada con `Abrir visor` y
  `Buscar un lugar`; la cámara solo se pide al abrir el visor. La búsqueda vive en el
  diálogo `#buscar` (catálogo de toda España, `Usar GPS` o pueblo de origen) y no necesita
  sensores. El diálogo atrapa el foco y lo devuelve al botón que lo abrió.
- **Descargas**: `#offlineDialog` muestra el progreso de localidades, cumbres y relieve;
  `#buscar` conserva la selección si llegan resultados tardíos y el lugar sigue en la lista.
- `#visorResultado` va fijo sobre la barra inferior (`#bar`) y oculta en `buscando` y
  `calibrando`, mostrando el nombre una sola vez en `#mejor`, botón `🎯 Ajustar` y fila de
  detalle en `#lista`.
- `#cal` es una barra inferior compacta con ajuste en vivo (`#calVivoRange`, `−1°/+1°`) y
  acceso plegable a los 5 métodos (`#calMetodos`) para no tapar el campo de visión.
- `#zoom` va a la derecha (`top: 50%; transform: translateY(-60%)`).
- `#capturar` va **aparte**, a la derecha, debajo del zoom; solo visible con cámara
  activa (`body.on`) y oculto con el panel plegado (`main.plegado`).

### 1.5 Captura de la vista (regla nueva de v65, JPEG desde v69)

- El botón **📷 Foto** (`#capturar`) compone un `<canvas>` con:
  frame de `#cam` (object-fit cover), silueta `#sil` si está visible y etiquetas
  `#etq > .et` redibujadas con su texto y color, guardando JPEG (calidad 0,92).
- **App Android (WebView):** llama a `AndroidApp.guardarImagen(base64, nombre)`.
  El puente Java escribe el JPEG en `Pictures/Screenshots` con **MediaStore** (API 29+),
  sin permisos de almacenamiento y sin diálogos. Aparece en el álbum **Capturas**.
- **Navegador / PWA:** no se puede escribir en la galería desde una web. Se descarga
  directamente en **Descargas** con `<a download>`, también sin diálogos.
- **Nunca vuelvas a usar `showSaveFilePicker`**: abría el diálogo de carpeta y nombre.
- En Android < 10 el puente devuelve `"0"` y se usa la descarga de la web.
- `guardarImagen` debe conservar la anotación `@JavascriptInterface` (R8 la protege).
- La app **no** declara permisos de almacenamiento: no los necesita en Android 10+.

### 1.6 Paquete de Play

- Copia `08_GOOGLE_PLAY` a `%TEMP%\opencode\play-pkg-<versión>\Pueblos-Google-Play-<versión>`.
- **Borra** `05_CLAVES` y `01_APP\anteriores`.
- Comprime a `C:\Proyectos\Pueblos\Pueblos-Google-Play-<versión>.zip`.
- Debe quedar en **21 entradas**, ~5,6 MB, **sin claves ni APK/AAB antiguos**.
- El ZIP **no** se sube a Play; se sube el `.aab` de `01_APP`.

### 1.7 Seguridad

- **Nunca** escribas tokens, contraseñas, `x-access-token` ni claves en el chat o en el
  código. Git usa la credencial ya guardada en el equipo.
- El paquete de Play nunca debe contener `05_CLAVES` ni `01_APP\anteriores`.
- La clave de subida está en `08_GOOGLE_PLAY\05_CLAVES\android.keystore` (alias `pueblos`).

### 1.8 Acceso privado (Opción 4, preparada en v66)

- Código: `C:\Proyectos\Pueblos\09_ACCESO_PRIVADO\worker.js` (Cloudflare Worker).
- Instrucciones: `09_ACCESO_PRIVADO\README.md`.
- El Worker valida un token (cookie `pueblos_token` o `?token=...`) contra la variable
  de entorno `ACCESS_TOKEN` y sirve la app desde GitHub Pages (`/Pueblos-V2/`).
- Sin token válido devuelve un 403 con un formulario para introducirlo.
- **No requiere cambiar el repositorio ni la app**: la app carga la URL normal y el
  usuario introduce el token la primera vez.
- Activación pendiente: crear cuenta en Cloudflare, mover el DNS de `marinweb.org` y
  configurar el Worker + variable + ruta. Ver README.

---

## 2. ESTADO ACTUAL (actualizar en cada release)

### 2.1 Web v78 — datos completos, calibración y selección fiable · commit `50f2b32`

Publicada y verificada en producción el 15/12/2026: código v78 y PDF con SHA-256 idéntico al local. `1aff77d705ff2b9d1f918af2913897a17f16a8d4a44907fb82f8b6b01fdffed0`.

- **Tarjeta de identificación**: muestra nombre, latitud, longitud, distancia y elevación
  para la mira, un toque o un destino. El nombre ocupa una fila propia y las acciones otra,
  sin solaparse en pantallas estrechas; el cierre con ✕ permanece hasta otra identificación.
- **Cumbres y herramientas**: los puntos tocados conservan tipo, coordenadas, distancia y
  elevación. Compartir, Perfil, Rutas y Copiloto usan el punto seleccionado; los enlaces de
  cumbres activan Picos. Copiloto conserva su destino al abrir el diálogo.
- **Calibración y accesibilidad**: «Calibra la brújula» abre el panel real mediante
  `abrirCalibracion()`, y los diálogos Perfil, Rutas y Copiloto atrapan y devuelven el foco.
- **Salida y fechas**: salir limpia aviso, anillo y tarjeta, además de cámara, GPS y voz.
  El gorro solo aparece en diciembre de 2026 y «¡Feliz 2027!» del 1 al 6 de enero de 2027.
- **Documentación**: guía actualizada con los nuevos datos, cierre y acciones; PDF regenerado.
- **Pruebas**: 9 comprobaciones Node y 9 de Chromium en verde, con cámara, GPS y orientación
  simulados; incluye datos, compartir, cierre, cumbres compartidas, fechas, foco y calibración.

### 2.2 Web v79 — calibración guardada y reapertura de tarjeta · commit `<pendiente>`

Publicada y verificada en producción el 15/12/2026.

- **Calibración guardada respeta identificación**: si existe una calibración manual (`off`, `tab` o método del 8), la app permite identificar aunque el sensor de brújula informe de precisión mala (±20° o más). El aviso «Brújula sin calibrar» solo bloquea cuando **no** hay calibración guardada y la precisión es mala. Unificadas las referencias de precisión: indicador (≤20°), método del 8 (≤10°), identificación (sin calibrar y prec < 0 o > 20). `actOcho()` se actualiza al llegar cada evento de orientación.
- **Tarjeta reapertura visible**: al cerrar la tarjeta con ✕, se guarda el resultado y aparece un botón fijo «Mostrar identificación» (`#reabrirVisor`) a la derecha sobre la barra inferior. Pulsarlo restaura el mismo nombre, coordenadas, distancia y elevación. También vuelve a abrirse al tocar otra etiqueta. El botón se oculta en estados `buscando` y `calibrando`.
- **Nueva función `recargarCalibracion()`** expuesta en `window` para recargar `off` y `tab` desde `localStorage` (útil en pruebas y si cambian externamente).
- **Pruebas**: 9 comprobaciones Node y 11 de Chromium en verde (2 nuevas: calibración guardada con precisión mala, y reapertura de tarjeta con botón y toque).

### 2.0.1 Web v77 — commit `4552953`

- Versionado completo de la tarjeta con latitud, longitud, distancia y elevación, y de la
  decoración temporal de la portada introducidas en el cambio anterior.

### 2.1 Web v73 — alineación de la guía y del manual con la versión publicada

Publicada el 10/12/2026. Sin cambios funcionales: la interfaz y el motor son los de v72.

- **Guía alineada**: `docs/guia.html` pasa de «versión 71» a «versión 73» en sus cuatro
  rótulos y se regenera `docs/guia-pueblos.pdf` (18 páginas, A4) desde la guía real.
- **Versionado completo**: `?v=73` en `index.html`, `sw.js`, `scripts/app.js` (worker) y
  `scripts/relieve-worker.js`; `VERSION = 'v73'` en el service worker.
- **Manual al día**: este documento pasa de v70 a v73 (faltaban v71 y v72) y se corrige la
  sección de pruebas y el procedimiento del PDF.
- **Pruebas**: 9 comprobaciones Node y 4 de Chromium en verde; PDF verificado por SHA-256
  en producción.

### 2.2 Web v72 — commit `fb4afdc`

Publicada y verificada en producción el 10/12/2026.

- **Desbordamiento a 320 px**: la portada ya no se sale en pantallas estrechas
  (`styles/portada.css`, `styles/layout.css`).
- **Catálogos conservados**: actualizar la web no borra los catálogos ni el relieve
  descargados; la limpieza se limita a las cachés de código antiguas.
- **CI en verde**: la ejecución de `157a3df` falló y se corrigió en `fb4afdc`; desde
  entonces «Verificar la web» pasa `npm test`, Chromium y la preparación de `dist/`.

### 2.3 Web v71 — commit `72ee4eb`

Publicada y verificada en producción el 10/12/2026. Es el rediseño grande.

- **Portada, visor y búsqueda nuevos**: dos acciones principales (abrir visor y buscar un
  lugar); la cámara solo se activa al abrir el visor.
- **Búsqueda sin cámara**: catálogo de toda España, GPS con botón o pueblo de origen para
  distancia y rumbo; al abrir el visor con destino, la flecha espera un rumbo fiable.
- **Sin conexión**: descarga explícita de localidades, cumbres y relieve con progreso;
  la guía queda disponible sin red tras instalar la caché.
- **Mis lugares**: exportar e importar JSON con validación y descarte de duplicados;
  IndexedDB guarda los cambios en una transacción.
- **Privacidad**: borrado de la última ubicación, política actualizada y fuentes locales
  (ya no se cargan desde Google).
- **Rendimiento y red**: relieve decodificado en Web Worker, elevaciones remotas solo para
  los puntos que faltan y plazo de red que cubre también la lectura del cuerpo.
- **Pruebas**: se añaden `tests/servicios.js` y `tests/navegador.js` (Chromium con
  Playwright) y el flujo `.github/workflows/verificar.yml`.

### 2.4 Web v70 — rediseño de interfaz, calibración en vivo y documentación

Publicada el 09/12/2026 (PDF regenerado en v71 y v73).

Cambios frente a v69:

- **Rediseño integral de interfaz**: HUD superior minimalista (`#fila1` con cinta de rumbo `#cintaRumbo`, `Buscar`, `＋ Añadir`, `✕ Salir` y chips pulsables), retícula óptica blanca con punto central coral, tarjeta inferior `#visorResultado` con botón rápido `🎯 Ajustar`, barra inferior simplificada (`Pueblos | + Aldeas | ⛰ Picos`, `🎯 Calibrar`, `⋯ Más`) y hoja secundaria `#masSheet` (`Alcance máximo`, `Ocultar tras montañas`, `Añadir un lugar`, `Guía e instrucciones`).
- **Calibración compacta en vivo**: `#cal` abre abajo con deslizador directo (`#calVivoRange`, `−1° / +1°`, `Deshacer`, `✓ Listo`) y `Métodos ▾` plegable para mantener abierto el campo de visión sobre la mira.
- **Sin duplicidad en la identificación**: `#mejor` muestra el nombre del punto apuntado una sola vez y `#lista` muestra tipo (`Ciudad`, `Villa`, `Pueblo`, `Aldea`, `Caserío` o `Cumbre`), distancia y margen/altura.
- **Control plegado y guía sincronizada**: `#capturar` se oculta al plegar el panel (`main.plegado`), versionado subido a **v70** en `index.html`, `sw.js` y `docs/guia.html` (actualizada a la nueva interfaz), y `MANUAL_CONTINUACION.md` guardado en el repositorio.

Pruebas: **las 7 pruebas Node en verde** (`estatico`, `busqueda`, `rumbo`, `vista`, `declinacion`, `calibracion`, `relieve`).

### 2.5 Web v69 — commit `e4a9764`

Publicada y verificada en producción el 19/11/2026.

Cambios frente a v68:

- **Captura en JPG**: las fotos de 📷 Capturar se guardan en formato JPEG (calidad 0,92)
  en lugar de PNG, tanto en la app Android (MediaStore, MIME `image/jpeg`, `.jpg`) como
  en la web/PWA (descarga `.jpg`).
- App Android actualizada a 1.6.7 (versionCode 14) con el puente `guardarImagen`
  escribiendo JPEG.

Pruebas: **todas en verde**.

### 2.6 Web v68 — commit `672a1f8`

Publicada y verificada en producción el 19/11/2026.

Cambios frente a v67:

- Botones de zoom y Capturar subidos un poco más arriba.
- Tras guardar la captura, se reactiva la cámara si se había suspendido
  (`recuperarCamara`), para no tener que volver a permitir el permiso.
- No se añade ninguna opción de subir a redes sociales; la captura solo se guarda en el
  móvil (galería en la app, Descargas en la web).

### 2.7 Web v67 — commit `9e67cc8`

Publicada y verificada en producción el 19/11/2026.

- **Línea del horizonte**: vuelve a dibujarse en gris (`rgba(255,255,255,.35)`) cuando la
  detección no es fiable, y en amarillo cuando sí lo es.

### 2.8 Web v66 — commit `db78442`

- **Opción A de privacidad**: `noindex, nofollow` en `index.html` y `privacidad.html` + `robots.txt`.

### 2.9 Web v65 — commit `d5371e3`

- **Capturar guarda sin diálogos**: en Android via `AndroidApp.guardarImagen` (`Pictures/Screenshots`) y descarga directa en navegador/PWA.

### 2.10 Web v76 — corrección de fallos y enlaces compartidos

Publicada el 13/12/2026 (commit pendiente).

- **Círculo de enfoque persistente**: el anillo que aparece al tocar la pantalla para
  identificar quedaba visible indefinidamente si el usuario tenía activada la opción
  «Reducir movimiento» del sistema. Se añade limpieza por `animationend` y temporizador
  de respaldo (1,2 s) en `anilloFoco()`, y se oculta también al salir.
- **Avisos de toque mal posicionados**: la variable `toqueY` se asignaba después de
  varios retornos tempranos, haciendo que el primer aviso (brújula, relieve, GPS,
  inclinación) saliera en posición incorrecta. Ahora se asigna al entrar en
  `identificarToque()`.
- **Enlace «Calibra la brújula» bloqueado por CSP**: usaba `onclick` en línea
  (prohibido por `script-src 'self'`). Se cambia a un enlace con `id="toqueCal"` y
  se asigna el manejador desde `app.js`; además se habilita `pointer-events:auto`
  solo en el enlace dentro de `#toque` (que tiene `pointer-events:none`).
- **Historial vacío**: la lectura y deduplicación usaban el campo `t` (tipo de lugar)
  en lugar de `ts` (timestamp). Corregido en `historialLeer()`, `historialGuardar()`
  y `historialAgregar()`.
- **Copiloto mantiene GPS/voz tras salir**: `salir()` no llamaba a
  `detenerCopiloto()`. Ahora lo hace (con `silencioso=true`) y se corrige el cálculo
  de avisos por distancia (usar valor absoluto y `null` inicial).
- **Enlaces compartidos no funcionaban**: se generaban URLs `?dest=...` pero no había
  código que las consumiera. Añadida `prepararDestinoCompartido()` que valida el JSON,
  prepara el destino y muestra aviso en la portada; el visor se abre solo al pulsar
  «Abrir visor» (sin pedir sensores antes).
- **Warning consola `#rutaCerrar`**: el ID real es `rutasCerrar` (plural). Corregido.
- **Seguridad CSP**: el vigilante de arranque se mueve a `scripts/arranque.js` (ya
  existente) y se referencia desde `index.html` y `sw.js`; no se relaja la política.
- **Pruebas nuevas**: test Playwright de círculo con `reducedMotion: 'reduce'` y test
  de enlace de calibración en aviso de toque.
- **Pruebas**: 9 comprobaciones Node y 6 de Chromium en verde; PDF de la guía
  regenerado y verificado por SHA-256 en producción.

### 2.11 Pendientes

- **Probar sensores en móvil real** (Safari iPhone y APK Android): cámara, GPS y brújula;
  falta confirmar la precisión y el arranque del visor en hardware.
- **Subir el AAB 1.6.7 a Play Console** (prueba cerrada o producción) y regenerar el ZIP.
- **Activar el acceso privado (Opción 4)**: seguir `09_ACCESO_PRIVADO\README.md`.
- **Borrar el repo antiguo** `laotra18630-cmd/Pueblos-V2`.
- `tests/humo.js`: instalar `puppeteer-core` en la raíz si se quiere usar.
- **Overpass**: en la última comprobación los espejos no devolvieron datos útiles;
  Open-Meteo sí respondió correctamente. Revisar los espejos antes de dar por buena una
  importación desde OpenStreetMap.

---

## 3. Cómo publicar una nueva versión web (v73 en adelante)

1. Edita el código y las pruebas.
2. `npm test` y `npm run test:navegador` (sección 1.3).
3. Crea `%TEMP%\opencode\docs-vN.js` (ver sección 4) y ejecútalo.
4. Regenera `docs/guia-pueblos.pdf` (ver sección 4.1).
5. `npm run preparar:publicacion` y comprueba que `dist/` tiene los 34 archivos.
6. Regenera el ZIP de Play si cambió el AAB/APK o los documentos de Play.
7. `git add -A`, `git commit -m "vN: ..."`, `git push origin main`.
8. Verifica producción (sección 1.2, punto 8).
9. **Actualiza la sección 2 de este manual** con la versión, el commit y los cambios.

---

## 4. Script de versión (plantilla)

Guarda como `%TEMP%\opencode\docs-vN.js` y ejecútalo con `node`.
Cambia los números cuando toque:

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
cambiar(raiz + '/index.html', [['?v=77', '?v=78']]);
cambiar(raiz + '/sw.js', [["const VERSION = 'v77'", "const VERSION = 'v78'"], ['?v=77', '?v=78']]);
cambiar(raiz + '/scripts/app.js', [['?v=77', '?v=78']]);
cambiar(raiz + '/scripts/relieve-worker.js', [['?v=77', '?v=78']]);
cambiar(raiz + '/scripts/modules/relief.js', [['?v=77', '?v=78']]);
cambiar(raiz + '/docs/guia.html', [['versión 77', 'versión 78'], ['· v77 ·', '· v78 ·']]);
```

### 4.1 PDF de la guía (procedimiento v73)

El PDF se genera en dos pasos: Playwright imprime la guía y PyMuPDF lo optimiza.

1. `cd C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos && npm ci`
2. `npx playwright install chromium` (una vez por equipo).
3. `node %TEMP%\opencode\pdf-guia.js` → `%TEMP%\opencode\guia-raw.pdf`, con
   `chromium.launch({ channel: 'chromium' })`, `viewport 900×1200`,
   `emulateMedia({ media: 'print' })`, `page.pdf({ printBackground: true,
   preferCSSPageSize: true })`.
4. Optimizar con PyMuPDF: pasar la portada a JPEG (`replace_image`, calidad 82) y guardar
   con `subset_fonts()` + `deflate=True, garbage=2`.
   - **No uses `rewrite_images()`**: deja huecos en los emojis (glifos Type3).
   - Resultado esperado: 18 páginas A4 y ~1,4 MB.
5. Copia el PDF a `docs/guia-pueblos.pdf` y anota su SHA-256 para compararlo con producción.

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

- **No uses** el JBR de Android Studio si es Java 25: Gradle 8.11.1 falla con
  «Unsupported class file major version 69».
- El SDK está en `C:\Migue\AppData\Local\Android\Sdk` (platform 36, build-tools 36).
- Sube `versionCode` y `versionName` en `app/build.gradle` en cada compilación que se
  suba a Play.

---

## 6. Historial de versiones

| Versión | Fecha | Cambios |
| --- | --- | --- |
| v61 | 2026-11 | La búsqueda oculta los pueblos tapados (rayos de 2,5°). |
| v62 | 2026-11 | Primer botón 📷 Capturar (sobre la barra). |
| v63 | 2026-11 | Barra de cámara en una línea con Capturar centrado. |
| v64 | 2026-11 | Barra en 5 columnas, zoom arriba, Capturar debajo del zoom. |
| v65 | 2026-11-18 | Capturar guarda sin diálogos: galería en la app (puente MediaStore) y Descargas en la web. Guía y privacidad actualizadas. |
| v66 | 2026-11-18 | Privacidad por enlace: `noindex, nofollow` + `robots.txt` (Opción A). No indexable en Google. |
| v67 | 2026-11-19 | Línea del horizonte vuelve a dibujarse en gris cuando no es fiable (y amarilla si lo es). |
| v68 | 2026-11-19 | Botones zoom/captura más arriba + recuperar cámara tras capturar. Sin compartir en redes. |
| v69 | 2026-11-19 | Captura en JPG (web + app). App 1.6.7. |
| v70 | 2026-12-09 | Rediseño completo de interfaz, calibración compacta en vivo, eliminación de nombre duplicado, ocultado de captura al plegar y guía v70. |
| v71 | 2026-12-10 | Rediseño de portada, visor y búsqueda: búsqueda sin cámara, descarga sin conexión, Mis lugares con JSON, privacidad, relieve en worker, cachés por versión, guía y PDF nuevos, CI con Playwright. |
| v72 | 2026-12-10 | Arregla el desbordamiento de la portada a 320 px y conserva los catálogos descargados. |
| v73 | 2026-12-10 | Alineación documental: guía y PDF a v73, versionado completo y manual al día (v71–v73). Sin cambios funcionales. |
| v75 | 2026-12-13 | Bug fix campo identificación (n=p[0] en lugar de n=p[2]); regeneración PDF guía v75 desde docs/guia.html; actualización manual v75; CSP y seguridad improvements. |
| v76 | 2026-12-13 | Círculo fijo con reduced-motion, avisos toque, enlace calibración CSP, historial (campo ts), copiloto limpieza GPS/voz, enlaces compartidos ?dest=, warning #rutasCerrar, vigilante arranque a archivo, 6 tests Chromium. |
| v77 | 2026-12-13 | Datos del punto y decoración temporal; versionado completo. |
| v78 | 2026-12-15 | Tarjeta con datos completos y cierre persistente; calibración, cumbres, compartir, diálogos y fechas corregidos; 9 pruebas Node y 9 Chromium. |
| v79 | 2026-12-15 | Calibración guardada permite identificar con precisión mala; tarjeta reapertura con botón Mostrar identificación; actOcho dinámico; recargarCalibracion(); 9 pruebas Node y 11 Chromium. |
| v80 | 2026-12-15 | Elimina botón Ajustar de la tarjeta de identificación (duplicado de Calibrar en barra inferior); reduce altura de la tarjeta; 9 pruebas Node y 11 Chromium. |
| v81 | 2026-12-15 | Bocadillo de identificación (#toque) rediseñado con flexbox column: nombre/icono arriba, detalle (distancia, elevación, precisión) abajo; más compacto y tapa menos la cámara; guía y PDF actualizados; 9 pruebas Node y 11 Chromium. |
| v82 | 2026-12-15 | Elimina bocadillo #toque en identificación exitosa (duplicado de tarjeta inferior); info va a #visorResultado con nombre centrado; tarjeta más compacta (padding 8px, gap 6px); guía y PDF actualizados; 9 pruebas Node y 11 Chromium. |

---

## 7. Regla de mantenimiento de este manual

Cada vez que se publique un cambio (web o Android):

1. Actualiza la cabecera (fecha, versión, commit).
2. Reescribe la sección **2. Estado actual** con los cambios reales.
3. Añade una fila al **historial** (sección 6).
4. Mueve a **Pendientes** lo que quede por hacer y tacha lo resuelto.

Si no se actualiza este manual, la siguiente IA no sabrá en qué estado está el proyecto.
