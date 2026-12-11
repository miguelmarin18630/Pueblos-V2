/* ============================================================
   Estado global compartido (single source of truth)
   ============================================================ */

// Posición y GPS
export let pos = null;
export let ultimaPos = null;
export let posElegida = null;
export let posAprox = false;
export let posFuente = '';
export let posFecha = 0;
export let oriUltima = 0;
export let oriN = 0;
export let oriNorte = false;
export let oriT0 = 0;

// Configuración de vista
export let zoom = 1;
export let alcance = 40;
export let verPicos = false;
export let verAldeas = false;
export let usarRelieve = true;
export let modoCoche = false;
export let FOVL = 69.4;
export const FOVDEF = 69.4;

// Constantes de versión y caché
export const VERSION_DATOS = 'v71';
export const nombreCacheDatos = 'que-pueblo-datos-' + VERSION_DATOS;
export const clavesDatos = ['data/pueblos.js', 'data/picos.js', 'data/relieve.bin'];
export let alTenerBase = null;
export const BASE = []; // se elimina en v2, mantenido por compatibilidad

// Getter/setter para constantes y configuración
export function getVERSION_DATOS() { return VERSION_DATOS; }
export function getNombreCacheDatos() { return nombreCacheDatos; }
export function getClavesDatos() { return clavesDatos; }
export function getUrlDatos(archivo) { return new URL(archivo + '?v=' + VERSION_DATOS, 'http://localhost').href; }
export function getAlTenerBase() { return alTenerBase; }
export function setAlTenerBase(v) { alTenerBase = v; }
export function getBASE() { return BASE; }

// Datos
export let P = [];
export let BD = null;
export let BDlisto = false;
export let PK = [];
export let PKALL = null;
export let pkCentro = null;
export let pkCargando = false;
export let pkEstado = '';
export let pkProx = 0;
export let pkSel = null;
export let pkSelT = 0;
export let pkBaseP = null;
export let pkBaseErr = false;

// Calibración
export let off = 0;
export let tab = {};
export let prec = null;
export let calList = [];
export let calAnd = null;
export let cal2 = { b: null, o: null };
export let calPend = null;
export let calVivoSnap = null;
export let calVivoDelta = 0;

// Relieve
export let DEMLOC = null;
export let demLocalP = null;
export let panGen = 0;
export let pan = null;
export let panEnCurso = false;
export let panBloq = 0;
export let elevC = {};
export let colaE = {};
export let pidiendoE = false;
export let fuenteRel = '';
export let errRel = '';
export let bloqRel = 0;
export let omUso = [];
export const RESERVA_ELEV = 100;

// Panorama horizonte para búsqueda
export let horRayos = {};
export let horClave = '';
export let visBusc = {};

// UI estado
export let selVis = null;
export let selVisT = 0;
export let tapSel = null;
export let tapPico = null;
export let etqHit = [];
export let etqNivel = {};

// Flecha / navegación
export let invActivo = false;
export let invDest = null;
export let invPendiente = false;
export let invAlineadoAnt = false;

// Navegación / modo coche
export let autoT = 0;
export let posT = 0;
export let velAlta = 0;
export let velBaja = 0;
export let rumboGPS = null;
export let velGPS = 0;
export let hdH = [];

// Cámara
export let stream = null;
export let pista = null;
export let capZoom = null;
export let zMax = 6;
export let modosFoco = [];
export let capDist = null;
export let stab = true;
export let stabX = 0, stabY = 0, stabEsc = 1;

// Búsqueda
export let buscarOrigen = null;
export let buscarModoOrigen = false;
export let buscarAntesOrigen = '';
export let buscarPeticion = 0;
export let buscarSel = null;
export let buscarModoUbic = false;
export let buscarClave = null;
export let buscarParametros = null;
export let buscarTapPend = null;

// Añadir lugares
let MIS = [];
let OSMX = [];

export function getMIS() { return MIS; }
export function setMIS(v) { MIS = v; }
export function getOSMX() { return OSMX; }
export function setOSMX(v) { OSMX = v; }
export let aTimer = null;
export let origenAnadir = null;

// Permisos y app
export let iniciando = false;
export let iniciarTimer = null;
export let inicioSesion = null;
export let esperaPermAndroid = null;
export let ubiEspera = null;
export let gpsVence = 0;
export let gpsAvT = 0;
export let tp = 0;
export let watchId = null;
export let camBusy = false;
export let camErr = '';
export let camSes = 0;
export let offlineEnCurso = false;

// Horizonte automático
export let hzAuto = true;
export let hzSil = true;
export let hzOff = 0;
export let hzH = 0;
export let hzT = 0;
export let hzConf = 0;
export let hzPrev = null;
export let hzDet = null;

// A2HS
export let a2hsEv = null;
export let a2hsT = 0;
export let a2hsVisto = false;

// Constantes
export const TOL = 3;
export const GRID = 0.1;
export const SZ = { city: 40, town: 36, village: 32, hamlet: 28, isolated_dwelling: 24 };
export const SZL = { city: 19, town: 17, village: 15, hamlet: 13, isolated_dwelling: 12 };
export const COL = { city: '#fb7185', town: '#fbbf24', village: '#fbbf24', hamlet: '#38bdf8', isolated_dwelling: '#38bdf8' };
export const COLPK = '#34d399';
export const TIPO_ETQ = { city: 'Ciudad', town: 'Villa o ciudad pequeña', village: 'Pueblo', hamlet: 'Aldea', isolated_dwelling: 'Caserío', peak: 'Pico' };
export const TIPO_OSM = { city: 'city', town: 'town', village: 'village', hamlet: 'hamlet', isolated_dwelling: 'isolated_dwelling' };
export const BUSCAR_KM = 80;
export const DEM_MAX = 1500;
export const RUMBO_PUNTOS = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SO'], [270, 'O'], [315, 'NO']];
export const OEF_MIN = 1.5, OEF_BETA = 0.10, OEF_DCUT = 1.0, OEF_SALTO = 15, OEF_CONF = 8, OEF_HUECO = 0.3;
export const UMBRAL_HD = 0.15, UMBRAL_PIT = 0.1, UMBRAL_ALT = 5;

// Cachés
export let cacheV = {};
export let enCurso = {};
export let sinRelK = {};
export let visCache = {};
export let visUso = {};
let gV = 0;

// Dirty flags para repintado
export let ultimoPintado = {
  lat: 0, lon: 0, alt: 0,
  hd: 0, pitF: 0,
  zoom: 1, alcance: 40,
  verPicos: false, verAldeas: false, usarRelieve: true,
  off: 0, tabK: '', hzOff: 0, hzH: 0
};

// Funciones de acceso al estado (para encapsulamiento futuro)
export function getPos() { return pos; }
export function setPos(v) { pos = v; }
export function getUltimaPos() { return ultimaPos; }
export function setUltimaPos(v) { ultimaPos = v; }
export function getVerPicos() { return verPicos; }
export function setVerPicos(v) { verPicos = v; }
export function getVerAldeas() { return verAldeas; }
export function setVerAldeas(v) { verAldeas = v; }
export function getUsarRelieve() { return usarRelieve; }
export function setUsarRelieve(v) { usarRelieve = v; }
export function getAlcance() { return alcance; }
export function setAlcance(v) { alcance = v; }
export function getZoom() { return zoom; }
export function setZoom(v) { zoom = v; }
export function getStabEsc() { return stabEsc; }
export function setStabEsc(v) { stabEsc = v; }
export function getModoCoche() { return modoCoche; }
export function setModoCoche(v) { modoCoche = v; }
export function getAutoT() { return autoT; }
export function setAutoT(v) { autoT = v; }
export function getPosT() { return posT; }
export function setPosT(v) { posT = v; }
export function getVelAlta() { return velAlta; }
export function setVelAlta(v) { velAlta = v; }
export function getVelBaja() { return velBaja; }
export function setVelBaja(v) { velBaja = v; }
export function getRumboGPS() { return rumboGPS; }
export function setRumboGPS(v) { rumboGPS = v; }
export function getVelGPS() { return velGPS; }
export function setVelGPS(v) { velGPS = v; }
export function getHdH() { return hdH; }
export function getWatchId() { return watchId; }
export function setWatchId(v) { watchId = v; }
export function getCamErr() { return camErr; }
export function setCamErr(v) { camErr = v; }
export function getCamBusy() { return camBusy; }
export function setCamBusy(v) { camBusy = v; }
export function getCamSes() { return camSes; }
export function incCamSes() { return ++camSes; }
export function getStab() { return stab; }
export function setStab(v) { stab = v; }
export function getHzOff() { return hzOff; }
export function getHzPara() { return hzPara; }
export function getOffPara() { return offPara; }
export function getDeclinacion() { return declinacion; }
export function getRumboC() { return rumboC; }
export function getPK() { return PK; }
export function setPK(v) { PK = v; }
export function getPKALL() { return PKALL; }
export function setPKALL(v) { PKALL = v; }
export function getPKBaseP() { return pkBaseP; }
export function setPKBaseP(v) { pkBaseP = v; }
export function getPKBaseErr() { return pkBaseErr; }
export function setPKBaseErr(v) { pkBaseErr = v; }
export function getBD() { return BD; }
export function setBD(v) { BD = v; }
export function getBDlisto() { return BDlisto; }
export function setBDlisto(v) { BDlisto = v; }
export function getP() { return P; }
export function setP(v) { P = v; }
export function getOff() { return off; }
export function setOff(v) { off = v; }
export function getTab() { return tab; }
export function setTab(v) { tab = v; }
export function getPan() { return pan; }
export function setPan(v) { pan = v; }
export function getDEMLOC() { return DEMLOC; }
export function setDEMLOC(v) { DEMLOC = v; }
export function getVisBusc() { return visBusc; }
export function getCacheV() { return cacheV; }
export function getPanGen() { return panGen; }
export function incPanGen() { return ++panGen; }
export function getSelVis() { return selVis; }
export function setSelVis(v) { selVis = v; }
export function getTapSel() { return tapSel; }
export function setTapSel(v) { tapSel = v; }
export function getInvActivo() { return invActivo; }
export function setInvActivo(v) { invActivo = v; }
export function getInvDest() { return invDest; }
export function setInvDest(v) { invDest = v; }
export function getInvAlineadoAnt() { return invAlineadoAnt; }
export function setInvAlineadoAnt(v) { invAlineadoAnt = v; }
export function getInvPendiente() { return invPendiente; }
export function setInvPendiente(v) { invPendiente = v; }
export function getPkCargando() { return pkCargando; }
export function setPkCargando(v) { pkCargando = v; }
export function getPkCentro() { return pkCentro; }
export function setPkCentro(v) { pkCentro = v; }
export function getPkProx() { return pkProx; }
export function setPkProx(v) { pkProx = v; }
export function getPkEstado() { return pkEstado; }
export function setPkEstado(v) { pkEstado = v; }
export function getPkSel() { return pkSel; }
export function setPkSel(v) { pkSel = v; }
export function getPkSelT() { return pkSelT; }
export function setPkSelT(v) { pkSelT = v; }
export function getStream() { return stream; }
export function setStream(v) { stream = v; }
export function getPista() { return pista; }
export function setPista(v) { pista = v; }
export function getCapZoom() { return capZoom; }
export function setCapZoom(v) { capZoom = v; }
export function getZMax() { return zMax; }
export function setZMax(v) { zMax = v; }
export function getModosFoco() { return modosFoco; }
export function setModosFoco(v) { modosFoco = v; }
export function getCapDist() { return capDist; }
export function setCapDist(v) { capDist = v; }
export function getHd() { return hd; }
export function setHd(v) { hd = v; }
export function getHdRaw() { return hdRaw; }
export function setHdRaw(v) { hdRaw = v; }
export function getPit() { return pit; }
export function setPit(v) { pit = v; }
export function getPitF() { return pitF; }
export function setPitF(v) { pitF = v; }
export function getOriN() { return oriN; }
export function setOriN(v) { oriN = v; }
export function getOriNorte() { return oriNorte; }
export function setOriNorte(v) { oriNorte = v; }
export function getOriUltima() { return oriUltima; }
export function setOriUltima(v) { oriUltima = v; }
export function getPrec() { return prec; }
export function setPrec(v) { prec = v; }
export function getStabX() { return stabX; }
export function setStabX(v) { stabX = v; }
export function getStabY() { return stabY; }
export function setStabY(v) { stabY = v; }
export function getPosElegida() { return posElegida; }
export function setPosElegida(v) { posElegida = v; }
export function getPosAprox() { return posAprox; }
export function setPosAprox(v) { posAprox = v; }
export function getPosFuente() { return posFuente; }
export function setPosFuente(v) { posFuente = v; }
export function getPosFecha() { return posFecha; }
export function setPosFecha(v) { posFecha = v; }
export function getBloqRel() { return bloqRel; }
export function getFuenteRel() { return fuenteRel; }
export function getErrRel() { return errRel; }
export function getOMCupo() { return omCupo; }
export function getReservaElev() { return RESERVA_ELEV; }
export function getVisCache() { return visCache; }
export function getVisUso() { return visUso; }
export function getEnCurso() { return enCurso; }
export function getSinRelK() { return sinRelK; }
export function getEtqHit() { return etqHit; }
export function getOcho8() { return ocho8; }
export function getOmLibres() { return omLibres; }
export function getPanBloq() { return panBloq; }
export function getPanEnCurso() { return panEnCurso; }
export function getUltimoPintado() { return ultimoPintado; }
export function setUltimoPintado(v) { ultimoPintado = v; }

// GPS state getters/setters
export let gpsT = 0;
export function getGpsT() { return gpsT; }
export function setGpsT(v) { gpsT = v; }
export function getGpsAvT() { return gpsAvT; }
export function setGpsAvT(v) { gpsAvT = v; }
export function getGpsVence() { return gpsVence; }
export function setGpsVence(v) { gpsVence = v; }

// App state getters/setters
export function getIniciando() { return iniciando; }
export function setIniciando(v) { iniciando = v; }
export function getInicioSesion() { return inicioSesion; }
export function setInicioSesion(v) { inicioSesion = v; }
export function getIniciarTimer() { return iniciarTimer; }
export function setIniciarTimer(v) { iniciarTimer = v; }
export function getUbiEspera() { return ubiEspera; }
export function setUbiEspera(v) { ubiEspera = v; }
export function getOriT0() { return oriT0; }
export function setOriT0(v) { oriT0 = v; }
export function getUltimo() { return ultimo; }
export function setUltimo(v) { ultimo = v; }