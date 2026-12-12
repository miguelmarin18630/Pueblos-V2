# Auditoría completa — ¿Qué pueblo es? (v74)

**Fecha:** 2026-12-12  
**Versión analizada:** v74 (commit 73df146)  
**Estado:** Funcional — 9/9 tests pasan

---

## 1. Análisis General (Tech Stack & Estructura)

### Stack tecnológico
| Componente | Tecnología |
|------------|------------|
| **Frontend** | Vanilla JS (ES2022), un IIFE monolítico (~4000 líneas en `scripts/app.js`) |
| **PWA** | Service Worker (`sw.js`), Web App Manifest (`manifest.json`), cache versionado |
| **Almacenamiento** | IndexedDB (catálogos, relieve, lugares usuario), localStorage (calibración, visibilidad, A2HS) |
| **Relieve** | Copernicus DEM GLO-90 embebido en `data/relieve.bin` (3.6 MB, 0.005° ~500m) |
| **APIs Web** | Geolocation, DeviceOrientation, DeviceOrientationEvent.requestPermission (iOS), Camera, Wake Lock, Vibration |
| **APIs Externas** | Overpass API (OpenStreetMap), Open-Meteo (elevación) |
| **Backend/Server** | Node.js 22+ (`server.js`) — servidor estático con CSP estricto |
| **Testing** | Node `--test` (9 suites) + Playwright (browser tests con simulación de sensores) |

### Arquitectura
```
app.js (IIFE único, ~4000 líneas)
├── Geometría y utilidades (brg, dst, dif, rotular, radPueblo, etc.)
├── Estado global (variables var en closure del IIFE)
├── Cámara, brújula, calibración, relieve, etiquetas
├── Búsqueda (por nombre + relieve + índice espacial 0.1°)
├── Navegación (flecha direccional, modo coche, GPS)
├── PWA (A2HS, offline, actualizaciones)
├── IndexedDB wrapper (kv store)
└── Módulos auxiliares cargados aparte:
    ├── scripts/ubicacion.js (GPS con timeout/retry)
    ├── scripts/red.js (fetch con AbortController)
    ├── scripts/relieve.js (decodificación zlib + interpolación bilineal)
    └── scripts/relieve-worker.js (Web Worker para descomprimir relieve)
```

### Puntos fuertes
- **Offline-first real**: catálogos (97k pueblos, 43k picos) + relieve (13 MB descomprimido) en caché
- **Relieve local**: no depende de red para panoramas completos tras primera carga
- **CSP estricta**: `'self'` only, `unsafe-inline` solo en styles (necesario por styles dinámicos)
- **Privacidad por diseño**: `noindex, nofollow`, robots.txt, sin tracking, datos locales
- **Tests exhaustivos**: 9 suites Node + 4 browser (Playwright con sensores simulados)

---

## 2. Errores de Programación / Fallos Lógicos

### 🔴 Críticos (C)

| ID | Problema | Archivo:Línea | Impacto |
|----|----------|---------------|---------|
| **C1** | `enfocar()` usa `pointsOfInterest` sin compensar `stabX/stabY/stabEsc` del estabilizador | `app.js` ~1800 | En iOS, el toque en pantalla no coincide con el punto real de la cámara |
| **C2** | `motivoErr()` no detecta `AbortError` en Firefox/Safari (nombre `AbortError` vs mensaje) | `app.js` ~2100 | Errores de red se muestran genéricos en lugar de "cancelado" |
| **C3** | `salir()` no limpia `ultimaPos` ni `posElegida` → quedan posiciones obsoletas | `app.js` ~4000 | Al volver a entrar, usa posición vieja sin avisar |
| **C4** | SW `fetch` de datos sin `credentials: 'same-origin'` | `sw.js:82` | Peticiones de datos (pueblos.js, relieve.bin) fallan si hay cookies/CORS |
| **C5** | `mediana()` devuelve `NaN` si array vacío (calibración horizonte) | `app.js` ~2800 | Crash silencioso en calibración sin datos |

### 🟠 Importantes (I)

| ID | Problema | Archivo:Línea | Impacto |
|----|----------|---------------|---------|
| **I1** | `tolMira()` sin guard para `prec` no finito/negativo | `app.js:31` | Margen de mira incorrecto si brújula da dato absurdo |
| **I2** | `stabEsc` desincronizado tras zoom (no se recalcula en `aplicarZoom`) | `app.js` ~1900 | Etiquetas se desplazan mal tras zoom |
| **I3** | `actualizarOSM()` no respeta `omCupo` → agota cupo Open-Meteo | `app.js` ~2400 | Elevaciones remotas fallan tras importar OSM |
| **I4** | Constante mágica `14.6e6` (curvatura Tierra) repetida 10+ veces | `app.js` múltiples | Mantenibilidad, riesgo de inconsistencia |
| **I5** | Breakpoint `#cintaRumbo` en 420px → en móviles estrechos se corta | `camera.css:420` | UI rota en <420px |
| **I6** | GPS retry sin límite → bucle infinito si GPS falla | `app.js` ~3600 | App se queda "Buscando ubicación…" indefinidamente |
| **I7** | Importación picos: validación `e>0` no existe (picos sin altura entran) | `app.js` ~3200 | Picos inválidos en lista |

### 🟡 Menores (M)

| ID | Problema | Archivo:Línea | Impacto |
|----|----------|---------------|---------|
| **M1** | Array `BASE` hardcoded (102 ciudades, ~6 KB) → innecesario, ya está en `pueblos.js` | `app.js:14` | Peso muerto, confusión con `P` |
| **M2** | `elevC` sobrescribe valores existentes al llegar relieve local | `app.js` ~170 | Pierde altitudes de red más precisas |
| **M3** | `prefers-reduced-motion` solo desactiva `button` transition | `base.css:148` | Animaciones CSS (spinner, modales) siguen corriendo |
| **M4** | `guardarVis()` sin try/catch en `localStorage.setItem` | `app.js:95` | Crash si storage lleno/privado |
| **M5** | IIFE no espera `DOMContentLoaded` → riesgo race condition | `app.js:9` | En teoría, `defer` lo evita pero frágil |

---

## 3. Seguridad y Privacidad

### 🔴 Críticos (S)

| ID | Problema | Archivo:Línea | Riesgo |
|----|----------|---------------|--------|
| **S1** | CSP `script-src 'self' 'unsafe-inline'` | `server.js:23` | XSS si hay inyección en HTML (aunque no hay inputs user-facing) |
| **S2** | Overpass API: coordenadas a 5 decimales (precisión ~1m) | `app.js` ~2300 | Filtración de ubicación exacta del usuario a terceros |
| **S3** | IndexedDB sin manejo `SecurityError` (Safari Private Browsing) | `app.js` ~500 | Crash total en modo privado iOS |
| **S4** | `localStorage` sin try/catch en múltiples sitios | `app.js` múltiples | Crash en modo privado / storage lleno |

### 🟢 Buenas prácticas ya implementadas
- `noindex, nofollow` + `robots.txt` → no indexable por buscadores
- Permissions-Policy restrictiva: `camera=(self), geolocation=(self), microphone=()`
- Sin tracking, analytics, ni cookies de terceros
- Datos OSM (ODbL) y Open-Meteo con atribución visible
- Android WebView puente `AndroidApp.guardarImagen` sin permisos storage (MediaStore)

---

## 4. Compatibilidad y APIs

| API | Estado | Notas |
|-----|--------|-------|
| `DeviceOrientationEvent.requestPermission()` | Solo iOS | Chrome Android la expone y devuelve `denied` — código lo maneja |
| `navigator.geolocation.watchPosition` | ✅ | Con fallback a `getCurrentPosition` |
| `Wake Lock API` | ✅ | Con fallback silencioso |
| `Vibration API` | ❌ No usada | Oportunidad: feedback háptico en calibración/destino |
| `Visual Viewport API` | ❌ No usada | Teclado virtual tapa botones en búsqueda |
| `IndexedDB` | ✅ | Con transacciones, migración de versión |
| `Service Worker` | ✅ | Cache versionado (código + datos separados) |

---

## 5. Análisis UX (Interfaz, Responsive, Navegación, Usabilidad)

### Problemas detectados

| ID | Problema | Severidad | Detalle |
|----|----------|-----------|---------|
| **UX1** | Teclado virtual tapa botones de búsqueda | 🟠 Importante | No hay listener `visualViewport` para hacer scroll |
| **UX2** | Sin feedback háptico en calibración OK / destino alcanzado | 🟡 Menor | `navigator.vibrate(10)` mejoraría confirmación táctil |
| **UX3** | Búsqueda vacía con GPS: no sugiere pueblos cercanos | 🟡 Menor | Usuario debe escribir aunque tenga GPS |
| **UX4** | Portada sin tema oscuro automático (`prefers-color-scheme`) | 🟡 Menor | Solo tema claro en portada, oscuro en visor |
| **UX5** | `#cintaRumbo` breakpoint 420px → se corta en móviles estrechos | 🟠 Importante | Ver **I5** |
| **UX6** | Modales no atrapan foco correctamente en algunos casos | 🟡 Menor | `sincronizarModal` usa `MutationObserver` pero puede fallar |
| **UX7** | Aviso "Pon el móvil en vertical" usa `screen.orientation` (bueno) | ✅ Bien | No usa media queries que el teclado activa |

### Navegación y flujo
- ✅ Dos acciones principales en portada: "Abrir visor" / "Buscar un lugar"
- ✅ Cámara solo se pide al abrir visor (no en portada)
- ✅ Búsqueda funciona sin sensores (catálogo completo + GPS opcional)
- ✅ Flecha direccional (`#invPanel`) integrada en flujo, no flotante
- ✅ Calibración compacta con slider en vivo + métodos plegables

---

## 6. Oportunidades de Optimización

### ⚡ Rendimiento

| ID | Oportunidad | Ganancia estimada |
|----|-------------|-------------------|
| **R1** | **Dirty flags en `pintarYa()`** — comparar estado anterior y saltar recálculo | CPU -60% en visor estático |
| **R2** | **Virtualized search list** — renderizar solo items visibles (IntersectionObserver) | Memoria -80% en listas 1000+ |
| **R3** | **Lazy-load elevaciones remotas** — solo pedir las que faltan en relieve local | Red -90% (ya implementado en `elevCargar`) |
| **R4** | **Web Worker para búsqueda** — mover `buscarVisible` a worker | Main thread libre |
| **R5** | **Debounce unificado** — `requestIdleCallback` para catálogo, `setTimeout` para búsqueda | Menos jank en móviles lentos |

### 🧹 Simplificación de código

| ID | Oportunidad | Impacto |
|----|-------------|---------|
| **CMP1** | Extraer `scripts/app.js` a ES modules (geometry, compass, camera, relief, labels, search, navigation, storage, ui) | Mantenibilidad, testabilidad |
| **CMP2** | Constante `CURVATURA = 1/14.6e6` global → eliminar 10 magic numbers | Legibilidad |
| **CMP3** | Unificar `guardarVis` / `guardarOff` / `guardarPosUbic` → helper genérico `kvSet(key, val)` | Menos duplicación |
| **CMP4** | `BASE` array → eliminar (ya en `pueblos.js`) | -6 KB |
| **CMP5** | Manejo `SecurityError` IndexedDB unificado (Safari Private) | Robustez |

### 📦 Recursos

| Recurso | Tamaño | Optimización |
|---------|--------|--------------|
| `data/relieve.bin` | 3.6 MB (13.4 MB descomprimido) | ✅ Ya comprimido zlib, cacheado SW |
| `data/pueblos.js` | ~2.1 MB (97k líneas) | ✅ Cacheado SW + IndexedDB |
| `data/picos.js` | ~1.2 MB (43k líneas) | ✅ Carga bajo demanda |
| `scripts/app.js` | ~120 KB | → Modularizar (CMP1) |
| Icons/PNG | ~200 KB | ✅ WebP para horizonte |

---

## 7. Nuevas Funcionalidades y Mejoras (Wishlist)

### 🎯 Prioridad Alta (Value/UX alto)

| Feature | Descripción | Esfuerzo |
|---------|-------------|----------|
| **Rutas guardadas (GPX/KML)** | Exportar/importar recorridos con waypoints | Medio |
| **Perfil de relieve interactivo** | Gráfico elevación vs distancia al tocar un pico/pueblo | Medio |
| **Compartir destino** | Web Share API (nativo) + fallback URL con coords | Bajo |
| **Historial de ubicaciones** | Últimas 20 posiciones con timestamp, exportable | Bajo |

### 🎯 Prioridad Media

| Feature | Descripción | Esfuerzo |
|---------|-------------|----------|
| **Modo copiloto** | Voz: "Gira a la izquierda en 200m", "Destino alcanzado" | Alto (SpeechSynthesis + i18n) |
| **Favoritos / Carpetas** | Agrupar "Mis lugares" con tags, colores, búsqueda | Medio |
| **Tema automático portada** | `@media (prefers-color-scheme: dark)` | Bajo |
| **Feedback háptico** | `navigator.vibrate(10)` en calibración OK / destino | Bajo |

### 🎯 Prioridad Baja (Nice to have)

| Feature | Descripción |
|---------|-------------|
| **Realidad aumentada (WebXR)** | Superposición etiquetas en cámara (experimental) |
| **Modo offline completo** | Descarga selectiva por provincia/bbox |
| **Colaboración** | Ver ubicación amigos (requiere backend) |
| **Widget Android** | Acceso rápido a "Abrir visor" / "Buscar" |

---

## 8. Resumen de Prioridades (Matriz de Acción)

| Prioridad | Categoría | Items | Esfuerzo Total |
|-----------|-----------|-------|----------------|
| **🔴 CRÍTICA** | Bugs + Seguridad | C1–C5, S1–S4 | ~2 días |
| **🟠 IMPORTANTE** | Bugs + UX + Compat | I1–I7, UX1, UX5 | ~3 días |
| **🟡 MENOR** | Code quality + UX | M1–M5, UX2–4, UX6 | ~2 días |
| **⚡ RENDIMIENTO** | Optimizaciones | R1–R5, CMP1–5 | ~5 días |
| **✨ FEATURES** | Nuevas | Top 4 alta + 3 media | ~10 días |

---

## 9. Plan de Acción Recomendado

### Fase 1: Críticos + Seguridad (Inmediato)
1. Fix C1–C5 (enfocar, AbortError, salir, SW credentials, mediana)
2. Fix S1–S4 (CSP, Overpass coords, IndexedDB SecurityError, localStorage try/catch)
3. Verificar: `npm test` + test manual en iOS Safari + Android Chrome

### Fase 2: Importantes + UX bloqueante (Semana 1)
1. Fix I1–I7 (tolMira guard, stabEsc sync, omCupo, CURVATURA const, breakpoint 380px, GPS retry limit, pico validation)
2. Fix UX1 (visualViewport listener en búsqueda), UX5 (breakpoint 380px)
3. Añadir `prefers-color-scheme: dark` en portada (UX4)

### Fase 3: Menores + UX pulido (Semana 1-2)
1. Fix M1–M5 (eliminar BASE, elevC no sobrescribe, reduced-motion global, localStorage try/catch)
2. UX2 (vibrate en calibración/destino), UX3 (sugerencias pueblos cercanos)
4. `prefers-reduced-motion` global completo

### Fase 4: Arquitectura + Rendimiento (Semana 2-3)
1. Modularizar `app.js` → ES modules (CMP1)
2. Constante `CURVATURA` global (CMP2)
3. Dirty flags en `pintarYa()` (R1) — mayor ganancia CPU
4. Virtualized search list (R2)
5. Helper `kvSet` unificado (CMP3)

### Fase 5: Features (Semana 3+)
1. Rutas GPX/KML, Perfil relieve, Compartir destino, Historial
2. Modo copiloto, Favoritos/carpetas

---

## 10. Checklist de Verificación Pre-Release

- [ ] `npm test` → 9/9 pass
- [ ] `npm run test:navegador` → 4/4 pass (Playwright)
- [ ] `npm run preparar:publicacion` → `dist/` con 34 archivos
- [ ] Versionado: `tools/versionar.cjs N` actualiza TODO (index.html, sw.js, app.js, relieve-worker.js, guia.html, package.json, manifest.json, MANUAL_CONTINUACION.md)
- [ ] PDF guía regenerado (`pdf-guia.js` + `opt-pdf.py`) → SHA-256 coincide producción
- [ ] `git add -A && git commit -m "vN: ..." && git push origin main`
- [ ] Verificar producción con `?v=aleatorio`: sw.js VERSION, index.html ?v=N, PDF SHA-256

---

*Fin de auditoría v74 — Próximo paso: autorizar Fase 1 (Críticos + Seguridad)*