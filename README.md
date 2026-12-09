# ¿Qué pueblo es?

Apunta con el móvil al horizonte y la app te dice **qué pueblo o pico tienes delante**,
poniendo los nombres sobre la imagen de la cámara. Funciona en el navegador y se puede
instalar como aplicación (PWA) en Android e iPhone.

**Demo:** https://pueblos.marinweb.org/

---

## Aplicación Android (APK)

**[Descargar Pueblos-V2-1.6.5.apk](https://github.com/miguelmarin18630/Pueblos-V2/releases/download/v1.6.5/Pueblos-V2-1.6.5.apk)**
(2,08 MB · Android 7.0 o superior)

El APK lleva la web dentro de un **WebView propio** (como la app antigua) y abre
<https://pueblos.marinweb.org> a pantalla completa. Es la app la que concede la
**ubicación y la cámara**, así que no depende del permiso por sitio de Chrome: basta con
el permiso de la app, que se pide solo al abrirla. Para instalar, descarga el archivo en el
móvil y permite la instalación desde esa fuente cuando Android lo pregunte.

La web se carga **en vivo** desde el sitio, así que las mejoras de la web llegan solas,
sin reinstalar el APK; solo hay que actualizar el APK cuando cambia la parte nativa.

- Paquete: `io.github.laotra18630cmd.pueblos` · versión 1.6.5 (código 12)
- Los permisos se piden al pulsar **«Iniciar identificación»** o **«Buscar en OpenStreetMap»**, no al abrir la app; al terminar se dejan de usar y se avisa.
- Al actualizar la app se **limpia la caché del WebView** y la web borra sus copias
  derivadas (base parseada, picos, relieve), conservando los pueblos añadidos, los
  ajustes y la última ubicación.
- En «Añadir un lugar» hay un botón para **borrar solo tus datos añadidos** (pueblos,
  picos y lugares de OpenStreetMap), sin tocar la base inicial ni el relieve.
- Si el permiso de la app se retiró, el aviso de ubicación incluye el botón
  **«Permitir ubicación y cámara»**, que vuelve a mostrar el diálogo de Android sin salir
  a los ajustes. Al concederlo, la app sigue sola.
- Usa la última ubicación conocida del móvil al arrancar y, si no hay GPS, permite
  **elegir el pueblo en la lista** y entrar con él.
- Se compila con Bubblewrap a partir del manifest de la PWA. El proyecto Android
  (keystore incluido) está en `C:\Proyectos\Pueblos\03_PROYECTO_ANDROID\Pueblos-Android`.
- La firma sigue siendo la misma que en las versiones anteriores, así que se instala
  encima sin desinstalar.

---

## Cómo abrirla en local

La cámara, el GPS, la brújula y el service worker **solo funcionan en `https://` o en
`http://localhost`**. Abrir el archivo con doble clic (`file://`) carga los pueblos, pero
no podrás activar la cámara ni el GPS.

Desde esta carpeta:

```powershell
python -m http.server 8765
```

Y abre <http://localhost:8765/> en el ordenador, o en el móvil usando la IP del PC en la
misma wifi:

```powershell
ipconfig
# luego, en el móvil: http://192.168.x.x:8765/
```

No hay que compilar nada: son HTML, CSS y JavaScript normales.

---

## Estructura

```
index.html                 Portada, panel, cámara, diálogos y controles
manifest.json              Datos de instalación de la PWA
sw.js                      Service worker: app y datos disponibles sin conexión
og-image.png               Tarjeta 1200×630 para previsualizar el enlace al compartirlo
robots.txt, sitemap.xml    Indexación
.nojekyll                  Evita el procesado Jekyll de GitHub Pages
icon.png                   Icono suelto
icons/                     Iconos 180/192/512 y maskable
styles/base.css            Variables, tipografía, botones y utilidades
styles/portada.css         Portada y pantalla de carga
styles/layout.css          Panel, menús, calibración y diálogos
styles/camera.css          Vídeo, etiquetas, mira, silueta, tarjeta y barra
styles/ayuda.css           Visor embebido de la guía completa
scripts/app.js             Motor completo (geometría, cámara, brújula, relieve…)
data/pueblos.js            Localidades de España (window.DATOS_PUEBLOS)
data/picos.js              Picos de España (window.DATOS_PICOS, se carga al activar Picos)
```

Los datos se cargan como scripts (`window.DATOS_PUEBLOS`) y no con `fetch`, para que la
app funcione también desde disco. `data/picos.js` no se descarga hasta que se pulsa
**Picos**, así la primera carga es más ligera.

---

## Cómo se usa

1. Pulsa **Apuntar al horizonte** y acepta cámara, ubicación y brújula.
2. Pon el móvil en vertical y apunta al horizonte. En la tarjeta inferior aparece el lugar
   bajo la mira con distancia, tipo y botón rápido **🎯 Ajustar**; las etiquetas flotantes
   muestran el entorno.
3. **Calibrar** abre el deslizador en vivo (±25°, paso 1°) y cinco métodos (lugar conocido,
   andando, dibujar un 8, horizonte y campo de visión).
4. La barra inferior cambia entre **Pueblos**, **+ Aldeas** y **⛰ Picos**, mientras **⋯ Más**
   agrupa **Alcance máximo** (40/80 km), **Ocultar tras montañas** (Relieve), **Añadir un lugar**
   y **Guía e instrucciones**.
5. **✕ Salir** apaga cámara, GPS y brújula.

En iPhone, el botón de instalar es *Compartir → Añadir a pantalla de inicio*. La app
necesita HTTPS para la cámara y para que el service worker funcione.

---

## Publicación (GitHub Pages)

El repositorio ya está preparado para servirse desde la **raíz** de la rama `main`:

1. **Settings → Pages**
2. *Source*: **Deploy from a branch**
3. *Branch*: `main` · carpeta `/` (root)
4. Guardar y esperar 1–2 minutos.

La app queda en `https://pueblos.marinweb.org/` (lo indica el archivo `CNAME`).

El archivo `.nojekyll` está incluido para que GitHub no procese los archivos con Jekyll.

> Para probar en el móvil con cámara hace falta HTTPS (o `localhost`), por eso GitHub
> Pages es la forma más sencilla.

---

## Rendimiento

GitHub Pages sirve todo con gzip, así que la primera carga es de **~1,23 MB**:

| Recurso | gzip |
|---|---|
| `data/pueblos.js` | 1.181 KB |
| `scripts/app.js` | 36 KB |
| CSS (4 hojas) | 8 KB |
| `index.html` | 6 KB |

Las coordenadas de `data/` van redondeadas a 5 decimales (~1 m de error máximo, medido
0,6 m), lo que ahorra ~340 KB sin cambiar ninguna entrada ni ningún nombre. `picos.js`
(656 KB gzip) solo se descarga al pulsar **Picos**. Desde la segunda visita todo sale de
la caché del service worker, sin red.

---

## Precisión

Tres cosas deciden qué sale bajo la mira, y las tres se pueden medir:

| Pieza | Antes | Ahora |
|---|---|---|
| Suavizado del rumbo | media móvil fija (α 0,2): 0,68° de temblor parado y **5,8° de retraso a 90°/s** | filtro One-Euro (1,5 Hz + 0,10·velocidad): **0,11°** y **1,5°** |
| Margen de la mira | 3° fijos | **1,5–3°** según el error que declara la brújula (`webkitCompassAccuracy`) |
| Orden de candidatos | ángulo + 0,04° por km (podía ganar el de al lado) | **solo ángulo**; la distancia desempata dentro de 0,25° |
| Picos | ±3° en horizontal, gana el más alto | **campo vertical real** (altura aparente con curvatura) y gana el más centrado en pantalla |

El filtro One-Euro sube su frecuencia de corte cuando detecta giro de verdad y la baja
cuando estás parado; además descarta un salto aislado de más de 15° salvo que la muestra
siguiente lo confirme, así una interferencia magnética no arrastra el rumbo. Los valores
están medidos con `tests/rumbo.js`, que extrae el `setH()` y el `picoMira()` reales de
`scripts/app.js` y los ejecuta con un sensor simulado.

Lo que **no** se puede arreglar solo con el rumbo: dos pueblos exactamente en la misma
línea de visión (uno a 20 km y otro a 40 km) son indistinguibles por ángulo. Para eso hace
falta la vertical (altura aparente) o que el relieve ocluya uno de los dos.

---

## Relieve y límites de Open-Meteo

El relieve se consulta a **Open-Meteo** (`api.open-meteo.com/v1/elevation`), el único
proveedor remoto: OpenTopoData se descartó porque su API no envía cabeceras CORS.

- Presupuesto local de **520 puntos/minuto** (el servicio permite 600) con ventana
  deslizante de 60 s.
- El panorama es **adaptativo**: elige la resolución angular más fina que quepa en el cupo
  (2,5° → 5° → 7,5°).
- Se reservan puntos para las altitudes de las etiquetas.
- El relieve descargado se guarda por celdas en **IndexedDB**, así al volver a la misma
  zona no se piden puntos otra vez.
- Si se agota el cupo, la app lo avisa y sigue funcionando **sin relieve**; se recupera sola.

Open-Meteo es gratuito para uso no comercial. Límites por IP: 600 peticiones/minuto y
5.000/hora (cada coordenada cuenta como una petición).

---

## Pruebas

Siete pruebas que no necesitan instalar nada, solo Node.js:

```powershell
node tests/estatico.js
node tests/busqueda.js
node tests/rumbo.js
node tests/vista.js
node tests/declinacion.js
node tests/calibracion.js
node tests/relieve.js
```

`estatico.js` comprueba el manifiesto, que todas las referencias locales existan, que no
haya ids duplicados ni CSS/JS en línea, que el service worker solo precargue archivos
reales y que los datos conserven el formato y el número de entradas.

`busqueda.js` comprueba el filtro de ocultación por relieve con el horizonte de rayos de 2,5°.

`rumbo.js` extrae `setH()`, `tolMira()`, `cmpMira()` y `picoMira()` del propio
`scripts/app.js` y los ejecuta con un sensor simulado: ruido, giros, picos de
interferencia, huecos de eventos, cruce del norte, tolerancias y el caso de una cumbre
cercana muy alta frente a otra lejana en la mira.

`vista.js` construye un panorama sintético y comprueba qué crestas tapan o dejan ver un
pueblo, además de los radios aparentes de las etiquetas y el corte de nombres largos.

`declinacion.js` compara el modelo WMM2025 de la app con valores de referencia.

`calibracion.js` extrae `calAndar()` y `sinBrujula()` de `scripts/app.js` y camina con un
GPS y una brújula simulados: recupera un desvío conocido, ignora las muestras con el móvil
inclinado y detecta los equipos sin datos de brújula.

`relieve.js` valida la integridad y precisión de `data/relieve.bin`.

La prueba de humo sí necesita un navegador:

```powershell
npm install puppeteer-core
python -m http.server 8765
node tests/humo.js http://localhost:8765/
```

Abre la app en Chrome/Edge con una pantalla de 390×844 y verifica que arranca **sin
errores de consola**, que carga las 86.359 localidades, que el botón de inicio se habilita
y que no hay desbordamiento horizontal.

---

## Créditos

- Pueblos y picos: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright),
  bajo licencia ODbL.
- Relieve: [Open-Meteo](https://open-meteo.com/).
- Autor: Miguel Marín.
