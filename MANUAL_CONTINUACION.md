# MANUAL DE CONTINUACIÓN — «¿Qué pueblo es?»

> **Este manual es obligatorio y vivo.** Cualquier IA que retome el proyecto debe leerlo
> entero y **actualizar la sección 2 (Estado actual) cada vez que se publique un cambio**.
> Última actualización: **9 de diciembre de 2026 · v70 web · app 1.6.7**.

---

## 0. Resumen rápido

| Dato | Valor |
| --- | --- |
| Proyecto | PWA + APK «¿Qué pueblo es?» |
| Web publicada | https://pueblos.marinweb.org |
| Repo web | `C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos` |
| Remoto | https://github.com/miguelmarin18630/Pueblos-V2.git (`main`) |
| Versión web actual | **v70** (pendiente de regenerar PDF local, commit y push) |
| App Android actual | **1.6.7** (versionCode **14**) |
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
   - `docs/guia.html`: `versión N-1` → `versión N` y `· vN-1 ·` → `· vN ·`.
   - `MANUAL_CONTINUACION.md`: sección 2 y cabecera.
4. Regenera el PDF: `node %TEMP%\opencode\pdf-guia.js`.
   - Si falla la primera vez por `networkidle0`, **reinténtalo**.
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
node tests/estatico.js       → RESULTADO: todo correcto
node tests/busqueda.js       → RESULTADO: todo correcto
node tests/rumbo.js          → RESULTADO: todo correcto
node tests/vista.js          → RESULTADO: todo correcto
node tests/declinacion.js    → RESULTADO: todo correcto
node tests/calibracion.js    → RESULTADO: todo correcto
node tests/relieve.js        → RESULTADO: todo bien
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
  `Añadir un lugar`, `Guía e instrucciones`).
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

### 2.1 Web v70 — rediseño de interfaz, calibración en vivo y documentación

Actualizada el 09/12/2026 (pendiente regenerar `docs/guia-pueblos.pdf` en entorno con Chrome/Puppeteer, commit y push).

Cambios frente a v69:

- **Rediseño integral de interfaz**: HUD superior minimalista (`#fila1` con cinta de rumbo `#cintaRumbo`, `Buscar`, `＋ Añadir`, `✕ Salir` y chips pulsables), retícula óptica blanca con punto central coral, tarjeta inferior `#visorResultado` con botón rápido `🎯 Ajustar`, barra inferior simplificada (`Pueblos | + Aldeas | ⛰ Picos`, `🎯 Calibrar`, `⋯ Más`) y hoja secundaria `#masSheet` (`Alcance máximo`, `Ocultar tras montañas`, `Añadir un lugar`, `Guía e instrucciones`).
- **Calibración compacta en vivo**: `#cal` abre abajo con deslizador directo (`#calVivoRange`, `−1° / +1°`, `Deshacer`, `✓ Listo`) y `Métodos ▾` plegable para mantener abierto el campo de visión sobre la mira.
- **Sin duplicidad en la identificación**: `#mejor` muestra el nombre del punto apuntado una sola vez y `#lista` muestra tipo (`Ciudad`, `Villa`, `Pueblo`, `Aldea`, `Caserío` o `Cumbre`), distancia y margen/altura.
- **Control plegado y guía sincronizada**: `#capturar` se oculta al plegar el panel (`main.plegado`), versionado subido a **v70** en `index.html`, `sw.js` y `docs/guia.html` (actualizada a la nueva interfaz), y `MANUAL_CONTINUACION.md` guardado en el repositorio.

Pruebas: **las 7 pruebas Node en verde** (`estatico`, `busqueda`, `rumbo`, `vista`, `declinacion`, `calibracion`, `relieve`).

### 2.2 Web v69 — commit `e4a9764`

Publicada y verificada en producción el 19/11/2026.

Cambios frente a v68:

- **Captura en JPG**: las fotos de 📷 Capturar se guardan en formato JPEG (calidad 0,92)
  en lugar de PNG, tanto en la app Android (MediaStore, MIME `image/jpeg`, `.jpg`) como
  en la web/PWA (descarga `.jpg`).
- App Android actualizada a 1.6.7 (versionCode 14) con el puente `guardarImagen`
  escribiendo JPEG.

Pruebas: **todas en verde**.

### 2.3 Web v68 — commit `672a1f8`

Publicada y verificada en producción el 19/11/2026.

Cambios frente a v67:

- Botones de zoom y Capturar subidos un poco más arriba.
- Tras guardar la captura, se reactiva la cámara si se había suspendido
  (`recuperarCamara`), para no tener que volver a permitir el permiso.
- No se añade ninguna opción de subir a redes sociales; la captura solo se guarda en el
  móvil (galería en la app, Descargas en la web).

### 2.4 Web v67 — commit `9e67cc8`

Publicada y verificada en producción el 19/11/2026.

- **Línea del horizonte**: vuelve a dibujarse en gris (`rgba(255,255,255,.35)`) cuando la
  detección no es fiable, y en amarillo cuando sí lo es.

### 2.5 Web v66 — commit `db78442`

- **Opción A de privacidad**: `noindex, nofollow` en `index.html` y `privacidad.html` + `robots.txt`.

### 2.6 Web v65 — commit `d5371e3`

- **Capturar guarda sin diálogos**: en Android via `AndroidApp.guardarImagen` (`Pictures/Screenshots`) y descarga directa en navegador/PWA.

### 2.7 Pendientes

- **Regenerar `docs/guia-pueblos.pdf`** localmente con `node %TEMP%\opencode\pdf-guia.js` a partir de `docs/guia.html` (v70) y hacer commit + push a `origin main`.
- **Subir el AAB 1.6.7 a Play Console** (prueba cerrada o producción) y regenerar el ZIP de Play.
- **Probar en móvil real** (Samsung/Xiaomi/iPhone): comprobar la nueva interfaz v70, calibración en vivo y captura JPG.
- **Activar el acceso privado (Opción 4)**: seguir `09_ACCESO_PRIVADO\README.md`.
- **Borrar el repo antiguo** `laotra18630-cmd/Pueblos-V2`.
- `tests/humo.js`: instalar `puppeteer-core` en la raíz si se quiere usar.

---

## 3. Cómo publicar una nueva versión web (v71 en adelante)

1. Edita el código y las pruebas.
2. Crea `%TEMP%\opencode\docs-v71.js` (ver sección 4) y ejecútalo.
3. `node %TEMP%\opencode\pdf-guia.js` (reintenta si falla).
4. Pasa las 7 pruebas de la sección 1.3.
5. Regenera el ZIP de Play si cambió el AAB/APK o los documentos de Play.
6. `git add -A`, `git commit -m "v71: ..."`, `git push origin main`.
7. Verifica producción (sección 1.2, punto 8).
8. **Actualiza la sección 2 de este manual** con la versión, el commit y los cambios.

---

## 4. Script de versión (plantilla)

Guarda como `%TEMP%\opencode\docs-v71.js` y ejecútalo con `node`.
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
cambiar(raiz + '/index.html', [['?v=70', '?v=71']]);
cambiar(raiz + '/sw.js', [["const VERSION = 'v70'", "const VERSION = 'v71'"], ['?v=70', '?v=71']]);
cambiar(raiz + '/docs/guia.html', [['versión 70', 'versión 71'], ['· v70 ·', '· v71 ·']]);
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

---

## 7. Regla de mantenimiento de este manual

Cada vez que se publique un cambio (web o Android):

1. Actualiza la cabecera (fecha, versión, commit).
2. Reescribe la sección **2. Estado actual** con los cambios reales.
3. Añade una fila al **historial** (sección 6).
4. Mueve a **Pendientes** lo que quede por hacer y tacha lo resuelto.

Si no se actualiza este manual, la siguiente IA no sabrá en qué estado está el proyecto.
