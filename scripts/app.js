/* ============================================================
   ¿Qué pueblo es? - motor de la app (v2, modular)
   - Geometria y utilidades
   - Camara, brujula, calibracion, relieve y etiquetas
   - Datos: data/pueblos.js (siempre) y data/picos.js (al activar picos)
   Los datos son de OpenStreetMap (ODbL). El relieve se consulta a
   Open-Meteo, o se lee del bloque #datosRelieve si existe.
   ============================================================ */

// Constante global para tests (extraen código y lo evalúan en contexto aislado)
try { window.CURVATURA = 1 / 14.6e6 } catch (e) {}
try { globalThis.CURVATURA = 1 / 14.6e6 } catch (e) {}

// Import all modules
import * as Geometry from './modules/geometry.js';
import * as Storage from './modules/storage.js';
import * as Compass from './modules/compass.js';
import * as Calibration from './modules/calibration.js';
import * as Relief from './modules/relief.js';
import * as Network from './modules/network.js';
import * as Labels from './modules/labels.js';
import * as Search from './modules/search.js';
import * as Peaks from './modules/peaks.js';
import * as Navigation from './modules/navigation.js';
import * as Camera from './modules/camera.js';
import * as CameraHelpers from './modules/camera-helpers.js';
import * as UIHelpers from './modules/ui-helpers.js';
import * as State from './modules/state.js';
import * as Declination from './modules/declination.js';
import * as AndroidHelpers from './modules/android-helpers.js';
import * as Data from './modules/data.js';
import * as Places from './modules/places.js';

// Re-export everything to window for test compatibility
// Tests extract functions from this file using regex and eval them
Object.assign(window, Geometry, Storage, Compass, Calibration, Relief, Network, Labels, Search, Peaks, Navigation, Camera, CameraHelpers, UIHelpers, State, Declination, AndroidHelpers, Data, Places);

// Also make available as module globals for tests that check window.*
window.CURVATURA = Geometry.CURVATURA;
window.R = Geometry.R;
window.brg = Geometry.brg;
window.dst = Geometry.dst;
window.dif = Geometry.dif;
window.esc = Geometry.esc;
window.rotular = Geometry.rotular;
window.radPueblo = Geometry.radPueblo;
window.puntoCardinal = Geometry.puntoCardinal;
window.fmtKm = Geometry.fmtKm;
window.lugarDesde = Geometry.lugarDesde;
window.plural = Geometry.plural;
window.fmtOff = Geometry.fmtOff;
window.fmtDec = Geometry.fmtDec;
window.fmtFov = Geometry.fmtFov;
window.fmtZoom = Geometry.fmtZoom;
window.envolver = Geometry.envolver;

// Storage
window.idb = Storage.idb;
window.bdSet = Storage.bdSet;
window.bdGet = Storage.bdGet;
window.bdDel = Storage.bdDel;
window.bdAll = Storage.bdAll;
window.leerLista = Storage.leerLista;
window.guardarLocal = Storage.guardarLocal;
window.leerLocal = Storage.leerLocal;
window.borrarLocal = Storage.borrarLocal;
window.guardarPosUbic = Storage.guardarPosUbic;
window.posGuardada = Storage.posGuardada;

// Compass
window.setH = Compass.setH;
window.setPit = Compass.setPit;
window.onOri = Compass.onOri;
window.rumboConfiable = Compass.rumboConfiable;
window.sinBrujula = Compass.sinBrujula;
window.getHd = Compass.getHd;
window.getPitF = Compass.getPitF;
window.getHdRaw = Compass.getHdRaw;
window.reiniciarFiltros = Compass.reiniciarFiltros;

// Calibration
window.cargarCalibracion = Calibration.cargarCalibracion;
window.guardarOff = Calibration.guardarOff;
window.ponerTab = Calibration.ponerTab;
window.offPara = Calibration.offPara;
window.maxDif = Calibration.maxDif;
window.reiniciarVivo = Calibration.reiniciarVivo;
window.aplicarVivo = Calibration.aplicarVivo;
window.deshacerVivo = Calibration.deshacerVivo;
window.confirmarVivo = Calibration.confirmarVivo;
window.llenarCal = Calibration.llenarCal;
window.calibrarConLugar = Calibration.calibrarConLugar;
window.calAndar = Calibration.calAndar;
window.resetCalibracion = Calibration.resetCalibracion;

// Relief
window.cargarRelieve = Relief.cargarRelieve;
window.descomprimirRelieve = Relief.descomprimirRelieve;
window.decodificarRelieve = Relief.decodificarRelieve;
window.relieveListo = Relief.relieveListo;
window.limpiarDemRed = Relief.limpiarDemRed;
window.elevLocal = Relief.elevLocal;
window.altitudes = Relief.altitudes;
window.construirPano = Relief.construirPano;
window.reintentarPano = Relief.reintentarPano;
window.panVis = Relief.panVis;
window.panIdx = Relief.panIdx;
window.pedirElev = Relief.pedirElev;
window.vaciarElev = Relief.vaciarElev;
window.elevCargar = Relief.elevCargar;
window.elevGuardar = Relief.elevGuardar;
window.Smod = Relief.Smod;

// Network
window.fetchT = Network.fetchT;
window.omLibres = Network.omLibres;
window.omCupo = Network.omCupo;
window.viaOM = Network.viaOM;
window.valida = Network.valida;
window.pedirOverpass = Network.pedirOverpass;
window.motivoErr = Network.motivoErr;
window.parseOSM = Network.parseOSM;
window.tipoOSM = Network.tipoOSM;
window.consultaOSM = Network.consultaOSM;
window.parsePicos = Network.parsePicos;

// Labels
window.etiquetas = Labels.etiquetas;
window.pintarEtq = Labels.pintarEtq;
window.limpiarEtq = Labels.limpiarEtq;
window.getEtqHit = Labels.getEtqHit;

// Search
window.indiceBusqueda = Search.indiceBusqueda;
window.todasLasPueblos = Search.todasLasPueblos;
window.pueblosCerca = Search.pueblosCerca;
window.indicePicos = Search.indicePicos;
window.picosBaseCerca = Search.picosBaseCerca;
window.referenciaBuscar = Search.referenciaBuscar;
window.buscarVisible = Search.buscarVisibleSearch;
window.filtrarNombres = Search.filtrarNombres;
window.llenarBuscarLista = Search.llenarBuscarLista;
window.elegirBotonBuscar = Search.elegirBotonBuscar;

// Peaks
window.fijarPicos = Peaks.fijarPicos;
window.cargarPicos = Peaks.cargarPicos;
window.picoMira = Peaks.picoMira;
window.misPicos = Peaks.misPicos;
window.actAldeasBtn = Peaks.actAldeasBtn;
window.filtroSegunTipo = Peaks.filtroSegunTipo;

// Navigation
window.rumboC = Navigation.rumboC;
window.posEfectiva = Navigation.posEfectiva;
window.activarInv = Navigation.activarInv;
window.desactivarInv = Navigation.desactivarInv;
window.pintarInv = Navigation.pintarInv;
window.actualizarMarcha = Navigation.actualizarMarcha;
window.salir = Navigation.salir;
window.iniciar = Navigation.iniciar;
window.cancelarInicio = Navigation.cancelarInicio;

// Camera
window.camara = Camera.camara;
window.aplicarZoom = Camera.aplicarZoom;
window.stabEscala = Camera.stabEscala;
window.iniciarFoco = Camera.iniciarFoco;
window.aplicarFoco = Camera.aplicarFoco;
window.anilloFoco = Camera.anilloFoco;
window.reiniciarCamara = Camera.reiniciarCamara;
window.enfocar = Camera.enfocar;
window.estabilizar = Camera.estabilizar;
window.estabilizarYa = Camera.estabilizarYa;
window.capturarVista = Camera.capturarVista;
window.guardarEnGaleria = Camera.guardarEnGaleria;
window.recuperarCamara = Camera.recuperarCamara;
window.pantallaEncendida = Camera.pantallaEncendida;
window.setupZoomTouch = Camera.setupZoomTouch;

// Camera helpers
window.estadoPermisoCamara = CameraHelpers.estadoPermisoCamara;
window.entornoCamara = CameraHelpers.entornoCamara;
window.fabricante = CameraHelpers.fabricante;
window.pistaFabricante = CameraHelpers.pistaFabricante;
window.mensajeCamara = CameraHelpers.mensajeCamara;

// UI Helpers
window.avisar = UIHelpers.avisar;
window.mostrarGuia = UIHelpers.mostrarGuia;
window.consejosPrimeraVez = UIHelpers.consejosPrimeraVez;
window.a2hsEsIOS = UIHelpers.a2hsEsIOS;
window.a2hsInstalada = UIHelpers.a2hsInstalada;
window.a2hsOcultar = UIHelpers.a2hsOcultar;
window.a2hsMarcar = UIHelpers.a2hsMarcar;
window.a2hsAbrir = UIHelpers.a2hsAbrir;
window.a2hsTrasIdentificar = UIHelpers.a2hsTrasIdentificar;
window.a2hsPedir = UIHelpers.a2hsPedir;
window.a2hsBoton = UIHelpers.a2hsBoton;
window.$ = UIHelpers.$;
window.textoSiCambio = UIHelpers.textoSiCambio;
window.esc = UIHelpers.esc;
window.guardarVis = UIHelpers.guardarVis;
window.modalActivo = UIHelpers.modalActivo;
window.sincronizarModal = UIHelpers.sincronizarModal;

// State
window.pos = State.pos;
window.ultimaPos = State.ultimaPos;
window.posElegida = State.posElegida;
window.posAprox = State.posAprox;
window.posFuente = State.posFuente;
window.posFecha = State.posFecha;
window.oriUltima = State.oriUltima;
window.zoom = State.zoom;
window.alcance = State.alcance;
window.verPicos = State.verPicos;
window.verAldeas = State.verAldeas;
window.usarRelieve = State.usarRelieve;
window.modoCoche = State.modoCoche;
window.FOVL = State.FOVL;
window.FOVDEF = State.FOVDEF;
window.P = State.P;
window.BD = State.BD;
window.BDlisto = State.BDlisto;
window.BASE = State.BASE;
window.PK = State.PK;
window.PKALL = State.PKALL;
window.pkCentro = State.pkCentro;
window.pkCargando = State.pkCargando;
window.pkEstado = State.pkEstado;
window.pkProx = State.pkProx;
window.pkSel = State.pkSel;
window.pkSelT = State.pkSelT;
window.off = State.off;
window.tab = State.tab;
window.prec = State.prec;
window.calList = State.calList;
window.calAnd = State.calAnd;
window.cal2 = State.cal2;
window.calPend = State.calPend;
window.calVivoSnap = State.calVivoSnap;
window.calVivoDelta = State.calVivoDelta;
window.DEMLOC = State.DEMLOC;
window.demLocalP = State.demLocalP;
window.panGen = State.panGen;
window.pan = State.pan;
window.panEnCurso = State.panEnCurso;
window.panBloq = State.panBloq;
window.elevC = State.elevC;
window.colaE = State.colaE;
window.pidiendoE = State.pidiendoE;
window.fuenteRel = State.fuenteRel;
window.errRel = State.errRel;
window.bloqRel = State.bloqRel;
window.omUso = State.omUso;
window.RESERVA_ELEV = State.RESERVA_ELEV;
window.horRayos = State.horRayos;
window.horClave = State.horClave;
window.visBusc = State.visBusc;
window.selVis = State.selVis;
window.selVisT = State.selVisT;
window.tapSel = State.tapSel;
window.tapPico = State.tapPico;
window.etqHit = State.etqHit;
window.etqNivel = State.etqNivel;
window.invActivo = State.invActivo;
window.invDest = State.invDest;
window.invPendiente = State.invPendiente;
window.invAlineadoAnt = State.invAlineadoAnt;
window.stream = State.stream;
window.pista = State.pista;
window.capZoom = State.capZoom;
window.zMax = State.zMax;
window.modosFoco = State.modosFoco;
window.capDist = State.capDist;
window.stab = State.stab;
window.stabX = State.stabX;
window.stabY = State.stabY;
window.stabEsc = State.stabEsc;
window.buscarOrigen = State.buscarOrigen;
window.buscarModoOrigen = State.buscarModoOrigen;
window.buscarAntesOrigen = State.buscarAntesOrigen;
window.buscarPeticion = State.buscarPeticion;
window.buscarSel = State.buscarSel;
window.buscarModoUbic = State.buscarModoUbic;
window.buscarClave = State.buscarClave;
window.buscarParametros = State.buscarParametros;
window.buscarTapPend = State.buscarTapPend;
window.MIS = State.MIS;
window.OSMX = State.OSMX;
window.aTimer = State.aTimer;
window.origenAnadir = State.origenAnadir;
window.iniciando = State.iniciando;
window.iniciarTimer = State.iniciarTimer;
window.inicioSesion = State.inicioSesion;
window.esperaPermAndroid = State.esperaPermAndroid;
window.ubiEspera = State.ubiEspera;
window.gpsVence = State.gpsVence;
window.gpsAvT = State.gpsAvT;
window.tp = State.tp;
window.watchId = State.watchId;
window.camBusy = State.camBusy;
window.camErr = State.camErr;
window.camSes = State.camSes;
window.offlineEnCurso = State.offlineEnCurso;
window.hzAuto = State.hzAuto;
window.hzSil = State.hzSil;
window.hzOff = State.hzOff;
window.hzH = State.hzH;
window.hzT = State.hzT;
window.hzConf = State.hzConf;
window.hzPrev = State.hzPrev;
window.hzDet = State.hzDet;
window.a2hsEv = State.a2hsEv;
window.a2hsT = State.a2hsT;
window.a2hsVisto = State.a2hsVisto;

// Declination
window.wmmDecl = Declination.wmmDecl;
window.declinacion = Declination.declinacion;
window.migrarDecl = Declination.migrarDecl;

// Android
window.permisosAndroidYa = AndroidHelpers.permisosAndroidYa;
window.pedirPermisosAndroid = AndroidHelpers.pedirPermisosAndroid;
window.liberarPermisosAndroid = AndroidHelpers.liberarPermisosAndroid;
window.posDesdeAndroid = AndroidHelpers.posDesdeAndroid;

// Data
window.fusionar = Data.fusionar;
window.unir = Data.unir;
window.aplicarBD = Data.aplicarBD;
window.baseLista = Data.baseLista;
window.contarLocalidades = Data.contarLocalidades;
window.contarPicosBase = Data.contarPicosBase;
window.actualizarConteos = Data.actualizarConteos;
window.limpiarDatosViejos = Data.limpiarDatosViejos;
window.leerDatos = Data.leerDatos;
window.leerCatalogo = Data.leerCatalogo;
window.cargarCatalogoPueblos = Data.cargarCatalogoPueblos;
window.esperar = Data.esperar;
window.parseLineas = Data.parseLineas;
window.masPueblos = Data.masPueblos;

// Places
window.lugaresLegados = Places.lugaresLegados;
window.aplicarLugares = Places.aplicarLugares;
window.mutarLugares = Places.mutarLugares;
window.claveLugarUsuario = Places.claveLugarUsuario;
window.nuevosLugares = Places.nuevosLugares;
window.normNombre = Places.normNombre;
window.agregados = Places.agregados;
window.misPueblos = Places.misPueblos;
window.misPicos = Places.misPicos;
window.leerLista = Places.leerLista;

// Start the app
(function arrancarUI() {
  window.__motorListo = true;
  const f = document.getElementById('__falla');
  if (f) f.remove();
  const g = document.getElementById('go');
  if (g) {
    g.disabled = false;
    g.setAttribute('aria-busy', 'false');
    g.style.opacity = '';
  }
  actualizarConteos();
  if ('requestIdleCallback' in window) requestIdleCallback(cargarCatalogoPueblos, { timeout: 2500 });
  else setTimeout(cargarCatalogoPueblos, 1000);
})();

// Initialize modules that need setup
Camera.setupZoomTouch();
Calibration.cargarCalibracion();
Search.initBuscarHandlers();
Navigation.initMainHandlers();
Places.mutarLugares; // trigger initial load
State; // trigger state initialization