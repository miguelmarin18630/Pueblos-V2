/* ============================================================
   Módulos ES - Exportaciones unificadas
   Punto de entrada principal para la app modular
   ============================================================ */

// Geometría y utilidades
export * from './geometry.js';

// Almacenamiento (IndexedDB, localStorage)
export * from './storage.js';

// Brújula y orientación
export * from './compass.js';

// Calibración
export * from './calibration.js';

// Relieve y panorama
export * from './relief.js';

// Red (fetch, Overpass, Open-Meteo)
export * from './network.js';

// Etiquetas sobre cámara
export * from './labels.js';

// Búsqueda
export * from './search.js';

// Picos
export * from './peaks.js';

// Navegación (flecha, modo coche)
export * from './navigation.js';

// Cámara
export * from './camera.js';
export * from './camera-helpers.js';

// UI helpers
export * from './ui-helpers.js';

// Estado global
export * from './state.js';

// Declinación magnética
export * from './declination.js';

// Android helpers
export * from './android-helpers.js';

// Datos y lugares
export * from './data.js';
export * from './data-helpers.js';
export * from './places.js';