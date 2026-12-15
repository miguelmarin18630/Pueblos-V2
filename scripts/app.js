/* ============================================================
   ¿Qué pueblo es? - motor de la app (v2, modular)
   - Geometria y utilidades
   - Camara, brujula, calibracion, relieve y etiquetas
   - Datos: data/pueblos.js (siempre) y data/picos.js (al activar picos)
   Los datos son de OpenStreetMap (ODbL). El relieve se consulta a
   Open-Meteo, o se lee del bloque #datosRelieve si existe.
   ============================================================ */
(function(){
"use strict";
// El motor ha empezado a ejecutarse: el vigilante del HTML ya no espera el archivo
try{window.__motorCargado=true}catch(e){}
// [nombre, lat, lon] — localidades de España (aprox.)
// La lista básica BASE se ha eliminado (102 ciudades, ~6 KB).
// El catálogo completo (97k localidades) se carga de data/pueblos.js y se cachea en IndexedDB.
var P=[];
// Une una lista detallada (OSM o base local) con la lista básica. Una ciudad básica solo se descarta
// si ya hay una localidad con el mismo nombre a menos de ~5 km (así no se pierden pueblos homónimos lejanos).
function fusionar(det,base){
  var idx=Object.create(null);det.forEach(function(p){(idx[p[0]]=idx[p[0]]||[]).push(p)});
  return det.concat(base.filter(function(b){return !(idx[b[0]]||[]).some(function(o){return Math.abs(o[1]-b[1])<0.045&&Math.abs(o[2]-b[2])<0.06})}));
}
var TOL=3,pos=null,ultimaPos=null,hd=0,sm=null;
// Posición elegida a mano en la lista (salida cuando el GPS está bloqueado) y
// aviso de que la posición actual es aproximada.
var posElegida=null,posAprox=false,posFuente="",posFecha=0,oriUltima=0;
// Margen angular de la mira. Si la brujula declara su error (webkitCompassAccuracy,
// en grados) se ajusta a el; si no, se queda en 3°, el margen de siempre.
// A más zoom, FOV menor -> tolerancia más estricta.
function tolMira(){
  if(typeof prec!=="number"||!isFinite(prec)||prec<0||prec>25)return TOL;
  var base=Math.max(1.5,Math.min(TOL,1+0.25*prec));
  // Zoom 1x -> factor 1.0, Zoom 6x -> factor 0.5 (mínimo 0.5°)
  var z=(typeof zoom==="number"&&zoom>1)?zoom:1;
  var factor=Math.max(0.5,1-0.1*(z-1));
  return base*factor;
}
// La puntuación combina centrado y distancia. A igual puntuación gana el más cercano.
function cmpMira(a,b){return (a.sc-b.sc)||(a.k-b.k)}
// Índice espacial: cuadrícula de 0,1° que se recalcula solo cuando P cambia de lista
var GRID=0.1,gridP=null,gridM=null;
function gridKey(i,j){return i*4000+j}
function crearCuadricula(lista){
  var grid=new Map();
  lista.forEach(function(q){
    var k=gridKey(Math.floor(q[1]/GRID),Math.floor(q[2]/GRID));
    var celda=grid.get(k);
    if(celda)celda.push(q);else grid.set(k,[q]);
  });
  return grid;
}
function consultarCuadricula(grid,la,lo,dLa,dLo){
  var out=[],i0=Math.floor((la-dLa)/GRID),i1=Math.floor((la+dLa)/GRID);
  var j0=Math.floor((lo-dLo)/GRID),j1=Math.floor((lo+dLo)/GRID);
  for(var i=i0;i<=i1;i++)for(var j=j0;j<=j1;j++){
    var celda=grid.get(gridKey(i,j));
    if(celda)for(var n=0;n<celda.length;n++)out.push(celda[n]);
  }
  return out;
}
var ventanaVista=null;
function enRecuadro(la,lo,dLa,dLo){
  if(gridP!==P){gridM=crearCuadricula(P);gridP=P;ventanaVista=null}
  var a=Math.floor((la-dLa)/GRID),b=Math.floor((la+dLa)/GRID);
  var c=Math.floor((lo-dLo)/GRID),d=Math.floor((lo+dLo)/GRID);
  var id=[a,b,c,d].join("/");
  if(!ventanaVista||ventanaVista.id!==id){
    ventanaVista={id:id,candidatos:consultarCuadricula(gridM,la,lo,dLa,dLo)};
  }
  return ventanaVista.candidatos;
}
// Acceso seguro por id: si un elemento no existe (por ejemplo, index.html viejo en la caché con un
// app.js nuevo) se devuelve un <div> suelto en vez de null, así "$(id).onclick=..." no rompe la app.
var $=function(i){
  var e=document.getElementById(i);
  if(e)return e;
  try{(window.__idsFaltan=window.__idsFaltan||[]).push(i);console.warn("Falta el elemento #"+i+" en index.html")}catch(x){}
  return document.createElement("div");
};
// Failsafe: la portada debe quedar usable aunque algo falle más abajo
try{var _g=document.getElementById("go");if(_g){_g.disabled=false;_g.removeAttribute("aria-busy")}}catch(e){}
var R=Math.PI/180;
var CURVATURA=1/14.6e6;
function brg(a,b,c,d){var L=(d-b)*R,y=Math.sin(L)*Math.cos(c*R),x=Math.cos(a*R)*Math.sin(c*R)-Math.sin(a*R)*Math.cos(c*R)*Math.cos(L);return (Math.atan2(y,x)/R+360)%360}
function dst(a,b,c,d){var p=(c-a)*R,q=(d-b)*R,h=Math.sin(p/2)*Math.sin(p/2)+Math.cos(a*R)*Math.cos(c*R)*Math.sin(q/2)*Math.sin(q/2);return 12742*Math.atan2(Math.sqrt(h),Math.sqrt(1-h))}
function dif(a,b){return Math.abs(((a-b+540)%360)-180)}
function esc(s){var d=document.createElement("div");d.textContent=s;return d.innerHTML}

var cacheV={},enCurso={},sinRelK={},pit=0,ocho8=false;
var visCache={},visUso={},gV=0;
try{visCache=JSON.parse(localStorage.getItem("vis")||"{}");if(!visCache||typeof visCache!=="object")visCache={}}catch(e){visCache={}}
Object.keys(visCache).forEach(function(k){cacheV[k]=visCache[k]});
function guardarVis(fuerza){
  if(!fuerza&&Date.now()-gV<5000)return;
  gV=Date.now();
  var ks=Object.keys(visCache);
  if(ks.length>2500){
    // fuera las 500 menos usadas (el sort es estable: a igualdad se va primero la más antigua)
    ks.sort(function(a,b){return (visUso[a]||0)-(visUso[b]||0)});
    ks.slice(0,500).forEach(function(k){delete visCache[k];delete cacheV[k];delete visUso[k]});
  }
  try{localStorage.setItem("vis",JSON.stringify(visCache))}catch(e){}
}
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden")guardarVis(true)});
var SZ={city:40,town:36,village:32,hamlet:28,isolated_dwelling:24},SZL={city:19,town:17,village:15,hamlet:13,isolated_dwelling:12};
function clave(p){var g=modoCoche?0.03:0.01;return p.n+p.la.toFixed(3)+p.lo.toFixed(3)+"|"+Math.round(pos.latitude/g)+","+Math.round(pos.longitude/g)+"|"+Math.round((pos.altitude||0)/300)}
// Altitudes del terreno: Open-Meteo. Guarda el motivo si no hay datos.
var errRel="";
function valida(h,n){return h&&h.length===n&&h.every(function(x){return typeof x==="number"&&isFinite(x)})}
var bloqRel=0;
var omUso=[];
// Open-Meteo cuenta cada coordenada como una llamada (máx. 600 por minuto): llevo la cuenta y me quedo por debajo
function omLibres(){var t=Date.now();omUso=omUso.filter(function(e){return t-e[0]<60000});return Math.max(0,520-omUso.reduce(function(s,e){return s+e[1]},0))}
// Deja libre este cupo para las altitudes de las etiquetas (se piden después del panorama)
var RESERVA_ELEV=100;
function omCupo(n){return omLibres()>=n}
async function viaOM(lats,lons){
  var j=await fetchT("https://api.open-meteo.com/v1/elevation?latitude="+lats.join(",")+"&longitude="+lons.join(","),null,15000,function(r){return r.json()});
  if(valida(j.elevation,lats.length))return{h:j.elevation,f:"Open-Meteo"};
  throw new Error(j.reason||"respuesta de elevación inválida");
}
// Nota: OpenTopoData se quito como respaldo porque su API no envia cabeceras CORS
// y el navegador bloquea la peticion. Open-Meteo es el unico proveedor remoto.
// ---- Relieve incluido en un archivo (data/relieve.bin) ----
// Todo el terreno de España, Baleares y Canarias a 0,005° (~500 m), en un archivo
// que se descarga una vez y se queda en el móvil (caché del service worker).
// Formato: zlib( [4 bytes: largo de cabecera][cabecera JSON][bytes bajos][bytes altos] ),
// alturas en int16 con diferencias por filas. Lo genera tools/generar-relieve.py.
var DEMLOC=null,demLocalP=null,panGen=0;
function descomprimirRelieve(buf){
  if(typeof Worker==="undefined")return decodificarRelieve(buf);
  return new Promise(function(resolve,reject){
    var w;
    try{w=new Worker("scripts/relieve-worker.js?v=81")}catch(error){resolve(decodificarRelieve(buf));return}
    var timer=setTimeout(function(){w.terminate();reject(new Error("Tiempo de preparación agotado"))},20000);
    function fin(){clearTimeout(timer);w.terminate()}
    w.onmessage=function(e){fin();if(e.data.error)reject(new Error(e.data.error));else resolve(e.data.relieve)};
    w.onerror=function(){fin();resolve(decodificarRelieve(buf))};
    w.postMessage(buf); // la copia local permite continuar si el trabajador no se inicia
  });
}
function cargarRelieve(){
  if(DEMLOC||demLocalP)return demLocalP;
  if(typeof DecompressionStream==="undefined")return null;
  demLocalP=leerDatos("data/relieve.bin",function(r){return r.arrayBuffer()})
    .then(descomprimirRelieve)
    .then(function(datos){DEMLOC=datos;relieveListo();return true})
    .catch(function(){return false})
    .finally(function(){demLocalP=null});
  return demLocalP;
}
// Al llegar el archivo se tira lo calculado con la red y se rehace el panorama con
// el relieve del móvil: es instantáneo y ya no depende del cupo de Open-Meteo.
function relieveListo(){
  try{
    bloqRel=0;panBloq=0;sinRelK={};pan=null;panEnCurso=false;panGen++;
    horRayos={};horClave=""; // el horizonte de la búsqueda se rehace con el relieve nuevo
    limpiarDemRed();
    if(pos&&document.body.classList.contains("on")){pintar();construirPano()}
  }catch(e){}
  try{if($("buscar").style.display==="flex"){visBusc={};buscarClave=null;llenarBuscarLista($("buscarTexto").value)}}catch(e){}
}
// Las celdas de relieve descargadas de Open-Meteo (hasta 72 MB) ya no se leen en
// España: se borran una sola vez para recuperar ese espacio.
function limpiarDemRed(){
  try{
    if(localStorage.getItem("relieveArchivo"))return;
    localStorage.setItem("relieveArchivo","1");
  }catch(e){return}
  setTimeout(function(){
    (async function(){
      try{
        var d=await idb();
        await new Promise(function(res){
          var t=d.transaction("kv","readwrite"),st=t.objectStore("kv"),c=st.openCursor();
          c.onsuccess=function(){var cur=c.result;if(cur){if(/^dem3:|^demIdx3$/.test(String(cur.key)))st.delete(cur.key);cur.continue()}};
          t.oncomplete=res;t.onerror=res;t.onabort=res;
        });
      }catch(e){}
    })();
  },8000);
}
// Altura en (la,lo) por interpolación entre las 4 celdas más cercanas; null si el punto queda fuera del relieve incluido
function elevLocal(la,lo){
  if(!DEMLOC)return null;
  for(var q=0;q<DEMLOC.b.length;q++){
    var k=DEMLOC.b[q],s=DEMLOC.s,fi=(k.n-la)/s-0.5,fj=(lo-k.w)/s-0.5;
    if(fi<-0.5||fj<-0.5||fi>k.r-0.5||fj>k.c-0.5)continue;
    fi=Math.min(Math.max(fi,0),k.r-1);fj=Math.min(Math.max(fj,0),k.c-1);
    var i=Math.min(Math.floor(fi),k.r-2),j=Math.min(Math.floor(fj),k.c-2),ty=fi-i,tx=fj-j,d=k.d,c=k.c;
    var a=d[i*c+j],b=d[i*c+j+1],e=d[(i+1)*c+j],f=d[(i+1)*c+j+1];
    return Math.round((a*(1-tx)+b*tx)*(1-ty)+(e*(1-tx)+f*tx)*ty);
  }
  return null;
}
// Todos los pedidos van a Open-Meteo; omLibres() reparte el cupo por minuto.
async function altitudes(lats,lons){
  var alturas=new Array(lats.length),faltan=[];
  for(var i=0;i<lats.length;i++){
    var h=elevLocal(Number(lats[i]),Number(lons[i]));
    if(h===null)faltan.push(i);else alturas[i]=h;
  }
  if(!faltan.length){errRel="";return{h:alturas,f:"relieve incluido"}}
  if(Date.now()<bloqRel)return null;
  try{
    if(!omCupo(faltan.length))throw new Error("cupo por minuto agotado");
    omUso.push([Date.now(),faltan.length]);
    var a=await viaOM(faltan.map(function(k){return lats[k]}),faltan.map(function(k){return lons[k]}));
    faltan.forEach(function(k,j){alturas[k]=a.h[j]});
    errRel="";return{h:alturas,f:a.f};
  }catch(e){
    errRel="Open-Meteo: "+motivoErr(e);
    bloqRel=Date.now()+(/hourly/i.test(e.message)?600000:25000);
    return null;
  }
}
var fuenteRel="";
// Comprueba si el pueblo p se ve desde aquí: relieve + curvatura de la Tierra (con refracción)
var colaV=[],activosV=0;
function verificar(p){
  var k=clave(p);
  if(enCurso[k]||cacheV[k]!==undefined)return;
  enCurso[k]=2;
  colaV.push({p:p,k:k});
  while(colaV.length>6){var x=colaV.shift();delete enCurso[x.k]}
  sigueCola();
}
function sigueCola(){
  while(activosV<3&&colaV.length){
    var x=colaV.shift();activosV++;
    verificarReal(x.p,x.k).then(function(){activosV--;sigueCola()},function(){activosV--;sigueCola()});
  }
}
async function verificarReal(p,k){
  if(!pos||clave(p)!==k){delete enCurso[k];return}
  enCurso[k]=1;
  var la=pos.latitude,lo=pos.longitude,D=p.k*1000;
  var n=Math.max(6,Math.min(60,Math.ceil(p.k/1.5)));
  var lats=[],lons=[],ds=[],i;
  for(i=0;i<=n;i++){var f=i/n;lats.push((la+(p.la-la)*f).toFixed(5));lons.push((lo+(p.lo-lo)*f).toFixed(5));ds.push(D*f)}
  var al=await altitudes(lats,lons);
  if(!pos||clave(p)!==k){delete enCurso[k];return}
  var rel=!!al,h,H0,H1,gps=pos.altitude;
  if(rel){
    h=al.h;fuenteRel=al.f;
    // Solo uso la altitud del GPS si claramente estoy muy por encima del suelo (avión, cumbre)
    H0=(typeof gps==="number"&&gps>h[0]+150)?gps:h[0]+2;
    H1=h[n]+10;
  }else{
    // Sin datos de relieve no puedo saber si hay montañas: solo curvatura y solo lo cercano
    h=[];for(i=0;i<=n;i++)h.push(0);
    H0=(typeof gps==="number"&&gps>2500)?gps:2;
    H1=10;
  }
  if(rel)delete sinRelK[k];else sinRelK[k]=true;
  var RT=7300000,ok=true;
  for(i=1;i<n;i++){
    var d=ds[i],bulto=d*(D-d)/(2*RT);
    if(h[i]+bulto>H0+(H1-H0)*d/D){ok=false;break}
  }
  if(!rel&&p.k>10)ok=false;
  cacheV[k]=ok;
  delete enCurso[k];
  if(rel){visCache[k]=ok;visUso[k]=Date.now();guardarVis()}
  else setTimeout(function(){delete cacheV[k];delete sinRelK[k]},30000);
  pintar();
}
var ochoActivo=false;
function actOcho(){
  var t=$("ochot");
  if(prec===null){t.textContent="Tu móvil no informa de la precisión, así que no puedo comprobar si el 8 ha funcionado. Dibújalo unos 10 segundos; para estar seguro, calibra también con un lugar que veas.";return}
  if(prec<0){t.textContent="Brújula sin calibrar. Sigue dibujando el 8 en el aire girando la muñeca…";return}
  if(prec<=10)ocho8=true;
  t.textContent=(prec<=10?"✓ Brújula calibrada. Ya puedes pulsar «Listo». ":"Sigue dibujando el 8… ")+"Precisión: ±"+Math.round(prec)+"°"+(prec<=10?"":" (objetivo: ±10° o menos)");
}
function cerrarOcho(){ochoActivo=false}
// Cuenta localidades a menos de km (en cualquier dirección o solo en la que apunta el móvil).
// «todos» cuenta también las aldeas, para poder explicar «solo hay aldeas aquí».
function contarPueblos(pe,hdc,km,soloDir,todos){
  var dLa=km/111,dLo=km/(111*Math.max(0.2,Math.cos(pe.latitude*R))),n=0,i,p,k;
  var cand=enRecuadro(pe.latitude,pe.longitude,dLa,dLo);
  for(i=0;i<cand.length;i++){
    p=cand[i];
    if(Math.abs(p[1]-pe.latitude)>=dLa||Math.abs(p[2]-pe.longitude)>=dLo)continue;
    k=dst(pe.latitude,pe.longitude,p[1],p[2]);
    if(k<=0.5||k>km)continue;
    // Las aldeas y caseríos solo cuentan si el modo «Con aldeas» está activo
    // (y, como en la pantalla, solo si están a menos de 12 km)
    var t=p[3]||"city";
    if(!todos&&(t==="hamlet"||t==="isolated_dwelling")&&(!verAldeas||k>12))continue;
    if(soloDir&&dif(brg(pe.latitude,pe.longitude,p[1],p[2]),hdc)>tolMira())continue;
    n++;
  }
  return n;
}
// Explica por qué no sale ningún pueblo y qué probar (se calcula solo si cambia la situación)
var spC={k:"",t:""};
function sinPueblos(pe,hdc,r){
  if(r.length)return "Hay pueblos en esa dirección, pero el relieve (las montañas) los tapa desde aquí. Prueba a apuntar un poco hacia un lado.";
  var k=[pe.latitude.toFixed(2),pe.longitude.toFixed(2),Math.round(hdc/3),alcance,verAldeas?1:0,P.length].join("|");
  if(spC.k===k)return spC.t;
  var t;
  var hayTodo=contarPueblos(pe,hdc,alcance,false,true);
  var hayDirTodo=contarPueblos(pe,hdc,alcance,true,true);
  var hayDir=contarPueblos(pe,hdc,alcance,true);
  if(!BD&&P.length===0){
    t="No tengo los pueblos de esta zona.";
  }else if(!hayTodo){
    t="No tengo pueblos a menos de "+alcance+" km de aquí.";
    if(alcance<80&&contarPueblos(pe,hdc,80,false,true)>0)t+=" Prueba con «Más lejos» (80 km).";
  }else if(!hayDir){
    if(!verAldeas&&hayDirTodo>0)t="Solo hay aldeas en esa dirección: pulsa «Con aldeas» para verlas.";
    else t="No hay pueblos en esa dirección a menos de "+alcance+" km."+((alcance<80&&contarPueblos(pe,hdc,80,true)>0)?" Prueba con «Más lejos» (80 km) o gira hacia otro lado.":" Gira hacia otro lado.");
  }else t="No veo ningún pueblo en esa dirección.";
  spC={k:k,t:t};return t;
}
// Indicadores de estado siempre visibles: GPS, brújula y calibración
var estC="";
function actualizarEstado(){
  var g,b,c,a;
  if(posFuente==="manual")g=["av","Origen elegido"];
  else if(posFuente==="guardada")g=["av","GPS guardado"];
  else if(pos&&Date.now()-posFecha>30000)g=["av","GPS sin actualizar"];
  else if(pos&&typeof pos.accuracy==="number"){a=pos.accuracy;g=a<=30?["ok","GPS ✓"]:a<=100?["av","GPS ⚠ ±"+Math.round(a)+" m"]:["mal","GPS ✕ ±"+Math.round(a)+" m"]}
  else g=["n","GPS …"];
  if(oriN>20&&!oriNorte)b=["mal","Brújula ✕ no fiable"];
  else if(oriNorte&&Date.now()-oriUltima>=8000)b=["mal","Brújula sin actualizar"];
  else if(oriN===0)b=(oriT0&&Date.now()-oriT0>4000)?["mal","Brújula ✕ sin datos"]:["n","Brújula …"];
  else if(prec!==null&&prec<0)b=["mal","Brújula ✕ haz el 8"];
  else if(prec!==null&&prec>20)b=["av","Brújula ⚠ ±"+Math.round(prec)+"°"];
  else b=["ok","Brújula ✓"+(prec!==null?" ±"+Math.round(prec)+"°":"")];
  if(prec!==null&&(prec<0||prec>20))ocho8=false;
  // Verde si la brújula está bien (calibrada, o precisa sin necesidad de calibrar); ámbar «Sin calibrar»
  // si hay datos de brújula pero falta calibrar; gris solo mientras aún no llega ningún dato.
  var calOk=brujulaCalibrada(),imprecisa=prec!==null&&(prec<0||prec>20);
  var corr=calOk?offPara(hd):0;
  c=calOk?(Math.abs(corr)>18?["av","Calibrada "+fmtOff(corr)]:["ok","Calibrada ✓"]):oriN===0?["n","Calibración …"]:imprecisa||prec===null?["av","Sin calibrar"]:["ok","Calibración ✓"];
  var k=g.join()+b.join()+c.join();
  if(k===estC)return;
  estC=k;
  [["eGps",g],["eBrj",b],["eCal",c]].forEach(function(x){var e=$(x[0]);e.className="ch "+x[1][0];e.textContent=x[1][1]});
}
actAldeasBtn();
var RUMBO_PUNTOS=[[0,"N"],[45,"NE"],[90,"E"],[135,"SE"],[180,"S"],[225,"SO"],[270,"O"],[315,"NO"]];
var cintaC="";
function pintarCintaRumbo(hdc){
  var el=$("cintaRumbo");if(!el)return;
  var r=Math.round(hdc)%360;if(r<0)r+=360;
  var items=[];
  RUMBO_PUNTOS.forEach(function(pt){
    var d=((pt[0]-r+540)%360)-180;
    if(Math.abs(d)<=52)items.push({d:d,t:pt[1]});
  });
  items.sort(function(a,b){return a.d-b.d});
  var html=items.map(function(it){
    var act=Math.abs(it.d)<=15?' class="cr-act"':'';
    return '<span'+act+'>'+it.t+'</span>';
  }).join("");
  if(html!==cintaC){cintaC=html;el.innerHTML=html}
}
var rafP=0;
var resultadoOculto=false;
// Un único formato para la mira, un toque y un destino buscado o compartido.
function puntoCompleto(p){
  if(!p)return null;
  var pico=p.pk===true||p.pico===true||p.t==="pico"||p.t==="peak";
  var e=typeof p.e==="number"&&isFinite(p.e)&&p.e>=0?p.e:null;
  if(e===null&&!pico)e=elevLocal(p.la,p.lo);
  var k=typeof p.dk==="number"?p.dk:(typeof p.k==="number"?p.k:(pos?dst(pos.latitude,pos.longitude,p.la,p.lo):null));
  return{n:p.n,la:p.la,lo:p.lo,t:pico?"pico":(p.t||"hamlet"),pk:pico,e:e,k:k,dk:k};
}
function mostrarResultadoPunto(p){
  p=puntoCompleto(p);
  $("mejor").textContent=p?((p.pk?"▲ ":"")+p.n):"—";
  $("mejor").style.color=p?colorDe(p):"";
  $("mejor").style.fontSize=p?Math.round(Math.min(26,(SZ[p.t]||30)*0.75))+"px":"24px";
  if(!p){$("lista").replaceChildren();return}
  var latLon=p.la.toFixed(4)+", "+p.lo.toFixed(4);
  var distancia=typeof p.k==="number"?distTxt(p.k):"—";
  var elevacion=typeof p.e==="number"?" · "+Math.round(p.e).toLocaleString("es-ES")+" m":"";
  $("lista").innerHTML='<div class="it"><span>'+esc(latLon)+'</span><span>'+esc(distancia+elevacion)+'</span></div>';
}
// Agrupa todas las peticiones de repintado en un solo dibujo por fotograma
function pintar(){
  if(rafP)return;
  rafP=requestAnimationFrame(function(){rafP=0;pintarYa()});
}
function rumboConfiable(){
  return oriNorte&&oriUltima>0&&Date.now()-oriUltima<8000&&(prec===null||(prec>=0&&prec<=25));
}
function pintarYa(){
  // La vista de cámara es la única que pinta mira, rumbo y avisos. En la portada
  // (antes de iniciar) no se escribe nada en #msg: los mensajes de "no veo
  // pueblos en esa dirección" no tienen sentido allí y tapaban los contadores.
  if(!pos||!document.body.classList.contains("on"))return;
  var fiable=rumboConfiable();
  document.body.classList.toggle("rumbo-listo",fiable);
  actualizarEstado();
  if(!fiable){
    textoSiCambio("rumbo","Sin rumbo");
    $("cintaRumbo").replaceChildren();
    cintaC="";
    $("mejor").textContent="Esperando brújula";
    $("mejor").style.color="";
    $("lista").replaceChildren();
    $("msg").textContent=oriN?"El rumbo aún no es fiable. Mantén el móvil en vertical y calibra la brújula.":"Puedes buscar lugares por nombre mientras esperamos un rumbo.";
    $("brj").textContent=camErr;
    $("camReintentar").hidden=!camErr;
    $("camAbrirChrome").hidden=!(camErr&&entornoCamara()==="instalada");
    limpiarEtq();
    $("sil").style.display="none";
    pintarInv();
    return;
  }
  var pe=posEfectiva();
  var hdc=rumboC();
  if(!panEnCurso&&Date.now()>=panBloq&&(!pan||pan.alc!==alcance||Math.abs(envolver(hdc-pan.c))>25||dst(pan.la,pan.lo,pos.latitude,pos.longitude)>1.5||(pan.paso>1&&Date.now()-pan.t>8000&&omLibres()>120)))construirPano();
  // Los grados van primero: en pantallas estrechas el chip se recorta y así nunca se pierde el rumbo
  $("rumbo").textContent=Math.round(hdc)+"° · "+Math.round(pitF)+"°";
  pintarCintaRumbo(hdc);
  actualizarEstado();
  var av=[];
  if(prec!==null){if(prec<0)av.push("Brújula sin calibrar: dibuja un 8 con el móvil.");else if(prec>20)av.push("Brújula poco precisa (±"+Math.round(prec)+"°): dibuja un 8 con el móvil.")}
  var nT=Object.keys(tab).length;
  if(!off&&!nT&&!ocho8&&oriN>10)av.push("Brújula sin calibrar: si el rumbo va desviado, usa «Calibrar».");
  if(off||nT)av.push("Calibrada: "+fmtOff(offPara(hd))+(nT?" ("+nT+" de 8 direcciones)":"")+" · declinación "+fmtDec(declinacion()));
  if((off||nT)&&Math.abs(offPara(hd))>18)av.push("Corrección guardada muy grande ("+fmtOff(offPara(hd))+"): si el rumbo no cuadra, usa «Quitar calibración».");
  if(!modoCoche&&Date.now()-autoT<5000)av.push("Brújula afinada con el GPS ("+fmtOff(offPara(hd))+").");
  if(modoCoche)av.push("🚗 Modo coche: que lo use el acompañante."+(Date.now()-autoT<5000?" Brújula corregida con el GPS ("+fmtOff(offPara(hd))+").":""));
  if(hzAuto&&Date.now()-hzT<8000)av.push("📷 Rumbo corregido con el horizonte ("+fmtOff(hzPara(hd))+", confianza "+Math.round(hzConf*100)+"%).");
  // Sin referencia al norte (Android sin brújula absoluta) o sin datos de orientación: el rumbo no es fiable
  if(oriN>20&&!oriNorte)av.unshift("⚠ Este navegador no da el rumbo respecto al norte: los resultados pueden no ser fiables. Prueba con Chrome o Safari actualizados.");
  else if(oriN===0&&oriT0&&Date.now()-oriT0>4000)av.unshift("⚠ No llegan datos de la brújula. Comprueba que el móvil tiene brújula y que el navegador tiene permiso.");
  if(camErr)av.unshift("📷 "+camErr);
  $("brj").textContent=av.join(" ");
  var camReB=$("camReintentar");
  if(camReB)camReB.hidden=!camErr;
  var camAbB=$("camAbrirChrome");
  if(camAbB)camAbB.hidden=!(camErr&&entornoCamara()==="instalada");
  var r=[],vis=null,pend=false,i,fuera=(pit<-40||pit>(verPicos?55:30)),pm=null;
  if(!fuera&&!verPicos){
    // Prefiltro rápido por recuadro (la base local puede tener decenas de miles de localidades y esto corre 10 veces/s)
    var z=(typeof zoom==="number"&&zoom>1)?zoom:1;
    var dmax=alcance,dLa=dmax/111,dLo=dmax/(111*Math.max(0.2,Math.cos(pe.latitude*R))),tol=Math.max(0.65,tolMira()/z);
    var fP=fEff(),vMaxP=Math.atan(innerHeight*0.5/fP)/R+3;
    r=enRecuadro(pe.latitude,pe.longitude,dLa,dLo).filter(function(p){return Math.abs(p[1]-pe.latitude)<dLa&&Math.abs(p[2]-pe.longitude)<dLo}).map(function(p){
      var k=dst(pe.latitude,pe.longitude,p[1],p[2]),d=dif(brg(pe.latitude,pe.longitude,p[1],p[2]),hdc),t=p[3]||"city",dv=0,inV=true;
      if(pan){var elC=elevC[p[1].toFixed(4)+","+p[2].toFixed(4)];if(typeof elC==="number"){var el=Math.atan2(elC+10-pan.H0-Math.pow(k*1000,2)*CURVATURA,k*1000)/R;dv=Math.abs(el-pitF);if(dv>vMaxP)inV=false}}
      var sc=Math.sqrt(d*d+0.35*dv*dv)+Math.min(k,40)*0.02;
      // p = [nombre, lat, lon, tipo] (ver parseLineas) → n=p[0], la=p[1], lo=p[2], t=p[3]
      return{t:t,n:p[0],la:p[1],lo:p[2],d:d,k:k,dv:dv,sc:sc,inV:inV};
    })
      .filter(function(p){return p.inV&&p.d<=tol&&p.k>0.5&&p.k<=alcance&&(verAldeas||(p.t!=="hamlet"&&p.t!=="isolated_dwelling"))&&!((p.t==="hamlet"||p.t==="isolated_dwelling")&&p.k>12)})
      .sort(cmpMira).slice(0,modoCoche?4:8);
    var prevVis=null;
    for(i=0;i<r.length;i++){
      var v=estadoVis(r[i]);
      if(v===true){
        if(!vis)vis=r[i];
        if(selVis&&r[i].n===selVis.n&&Math.abs(r[i].la-selVis.la)<1e-6&&Math.abs(r[i].lo-selVis.lo)<1e-6)prevVis=r[i];
        if(vis&&prevVis)break;
      }
      if(v===undefined&&!vis){
        pend=true;lanzarVis(r[i]);
        if(i+1<r.length&&estadoVis(r[i+1])===undefined)lanzarVis(r[i+1]);
        break;
      }
    }
    if(vis&&prevVis&&prevVis!==vis&&prevVis.sc<=vis.sc+0.45&&Date.now()-selVisT<1500)vis=prevVis;
  }
  if(vis){if(!selVis||selVis.n!==vis.n||Math.abs(selVis.la-vis.la)>1e-6||Math.abs(selVis.lo-vis.lo)>1e-6){selVisT=Date.now();historialAgregar({n:vis.n,la:vis.la,lo:vis.lo,t:vis.t})}}
  else selVisT=0;
  selVis=vis;
  if(vis)a2hsTrasIdentificar();
  // El aviso depende del pueblo mostrado (o de un fallo global reciente), no de la última consulta suelta
  var sinRel=usarRelieve?(vis?(panVis(vis)===null&&sinRelK[clave(vis)]===true):(!pan&&Date.now()<bloqRel)):false;
  // La tarjeta se dibuja después de elegir también la cumbre de la mira.
  $("msg").textContent=fuera?"Apunta hacia el horizonte con el móvil en vertical.":!usarRelieve?"Relieve desactivado: se muestran los pueblos por dirección, sin comprobar si una montaña los tapa.":vis?(sinRel?"⚠ Sin datos de relieve"+(errRel?" ("+errRel+")":"")+": solo compruebo lo cercano (menos de 10 km).":"Relieve comprobado ("+fuenteRel+")"):pend?(panEnCurso?"Descargando el relieve de la zona… "+panProg:"Comprobando visibilidad…"):(sinRel?"No veo ningún pueblo cercano. Sin datos de relieve"+(errRel?" ("+errRel+")":"")+" no puedo comprobar lo lejano.":sinPueblos(pe,hdc,r));
  $("msg").className=(!fuera&&!vis&&!pend&&!sinRel)?"aviso":"";
  if(verPicos){
    // Modo picos: el panel habla de picos, no de pueblos
    if(pos&&!pkCargando&&Date.now()>pkProx&&(!PK.length||(pkCentro&&dst(pos.latitude,pos.longitude,pkCentro.la,pkCentro.lo)>=20)))cargarPicos();
    pm=(!fuera&&PK.length)?picoMira(pe,hdc):null;
    if(pm)a2hsTrasIdentificar();
    $("msg").className=(pkEstado==="error"||(!fuera&&PK.length&&!pm&&pan))?"aviso":"";
    $("msg").textContent=fuera?"Baja un poco el móvil: apunta hacia la cumbre, no al cielo.":
      pkEstado==="cargando"&&!PK.length?"Descargando los picos de tu zona (radio de 80 km)…":
      pkEstado==="error"&&!PK.length?"No pude descargar los picos (sin conexión o servidor ocupado). Reintentando…":
      !PK.length?"Aún no hay picos cargados.":
      !pan?"Descargando el relieve de la zona… "+panProg:
      pm?PK.length+" picos cargados · alcance "+alcance+" km":
      "Ningún pico en la mira (hasta "+alcance+" km). Prueba a girar o pulsa «Más lejos».";
  }
  mostrarResultadoPunto(tapPico||tapSel||(verPicos?pm:vis));
  if(document.body.classList.contains("on")&&!fuera)etiquetas(pe,hdc,pm);else limpiarEtq();
  dibujarSilueta(hdc);
  if(invActivo)pintarInv();
  if(ochoActivo)actOcho();
  actualizarBotonesDestino();
}
// Actualiza visibilidad de botones Compartir y Perfil según haya destino
function actualizarBotonesDestino(){
  var hay=!!obtenerDestinoActual();
  if($("compartirDestino"))$("compartirDestino").hidden=!hay;
  if($("perfilRelieve"))$("perfilRelieve").hidden=!hay;
}
// ---- Compartir destino ----
function obtenerDestinoActual(){
  return tapPico||tapSel||(invActivo&&invDest)||selVis||(verPicos?pkSel:null)||null;
}
function urlDestino(dest){
  if(!dest)return location.href;
  dest=puntoCompleto(dest);
  var base=location.origin+location.pathname.replace(/\/+$/,"");
  return base+"?dest="+encodeURIComponent(JSON.stringify({n:dest.n,la:dest.la,lo:dest.lo,t:dest.t||"hamlet",pk:!!dest.pk,e:dest.e||null}));
}
var destinoCompartido=null;
function prepararDestinoCompartido(){
  var d;
  try{
    var valor=new URLSearchParams(location.search).get("dest");
    if(!valor||valor.length>2000)return;
    d=JSON.parse(valor);
  }catch(e){return}
  if(!d||typeof d.n!=="string"||!d.n.trim()||typeof d.la!=="number"||typeof d.lo!=="number"||!isFinite(d.la)||!isFinite(d.lo)||Math.abs(d.la)>90||Math.abs(d.lo)>180)return;
  var pico=d.pk===true||d.t==="peak"||d.t==="pico";
  var tipos=["city","town","village","hamlet","isolated_dwelling","suburb","neighbourhood"];
  destinoCompartido={n:d.n.trim().slice(0,120),la:d.la,lo:d.lo,t:pico?"pico":(tipos.indexOf(d.t)>=0?d.t:"hamlet"),pk:pico,e:pico&&typeof d.e==="number"&&isFinite(d.e)&&d.e>=0&&d.e<=9000?d.e:null};
  invDest=destinoCompartido;invPendiente=true;
  textoSiCambio("inicioEstado","Destino compartido: "+destinoCompartido.n+". Pulsa «Abrir visor» para activar la cámara y el GPS.");
  var titulo=document.querySelector("#go .go1");if(titulo)titulo.textContent="Abrir destino compartido";
}
function compartirDestino(){
  var dest=obtenerDestinoActual();
  if(!dest){avisar("No hay destino para compartir",2500);return}
  var url=urlDestino(dest);
  var txt=dest.n+(dest.pk?" (pico)":"")+" · "+(dest.k?dest.k.toFixed(1)+" km":"")+"\n"+url;
  if(navigator.share&&navigator.canShare({text:txt,url:url})){
    navigator.share({title:dest.n,text:txt,url:url}).catch(function(e){if(e.name!=="AbortError")fallbackShare(url,txt)});
  }else{
    fallbackShare(url,txt);
  }
}
function fallbackShare(url,txt){
  if(navigator.clipboard){
    navigator.clipboard.writeText(txt).then(function(){
      avisar("Enlace copiado al portapapeles",2500);
    }).catch(function(){prompt("Copia este enlace:",url)});
  }else{
    prompt("Copia este enlace:",url);
  }
}
// ---- Perfil de relieve interactivo ----
var perfilDest=null;
function abrirPerfil(dest){
  perfilDest=dest||obtenerDestinoActual();
  if(!perfilDest){avisar("No hay destino para el perfil",2500);return}
  if(!pos){avisar("Necesitas ubicación GPS para el perfil",3000);return}
  $("perfil").hidden=false;
  $("perfilInfo").textContent="Calculando perfil hacia "+perfilDest.n+"...";
  $("perfilDetalles").innerHTML="";
  // Calcular perfil en background
  setTimeout(function(){calcularPerfil()},50);
}
function cerrarPerfil(){
  $("perfil").hidden=true;
  perfilDest=null;
}
async function calcularPerfil(){
  if(!perfilDest||!pos)return;
  var la1=pos.latitude,lo1=pos.longitude,la2=perfilDest.la,lo2=perfilDest.lo;
  var dist=dst(la1,lo1,la2,lo2);
  if(dist<0.1){$("perfilInfo").textContent="Destino demasiado cerca para perfil";return}
  // Muestras cada ~200 m a lo largo de la línea
  var n=Math.min(100,Math.max(20,Math.round(dist*1000/200)));
  var puntos=[],lats=[],lons=[];
  for(var i=0;i<=n;i++){
    var t=i/n;
    var la=la1+t*(la2-la1),lo=lo1+t*(lo2-lo1);
    puntos.push({la:la,lo:lo,d:dist*t});
    lats.push(la.toFixed(5));lons.push(lo.toFixed(5));
  }
  // Obtener elevaciones: primero del relieve local (pan/DEM), luego red
  var elevaciones=[];
  var usenPan=pan&&usarRelieve&&DEMLOC;
  if(usenPan){
    // Usar panVis para cada punto (rápido, offline)
    for(var i=0;i<puntos.length;i++){
      var p=puntos[i];
      var e=elevLocal(p.la,p.lo);
      elevaciones.push(e!==null?e:NaN);
    }
  }else{
    // Pedir a Open-Meteo en tandas
    var CHUNK=50;
    for(var i=0;i<lats.length;i+=CHUNK){
      var al=await altitudes(lats.slice(i,i+CHUNK),lons.slice(i,i+CHUNK));
      if(al&&al.h)elevaciones.push(...al.h);
      else elevaciones.push(...new Array(Math.min(CHUNK,lats.length-i)).fill(NaN));
    }
  }
  // Rellenar NaN con interpolación
  var ultimo=null;
  for(var i=0;i<elevaciones.length;i++){
    if(!isNaN(elevaciones[i])){ultimo=elevaciones[i];continue}
    if(ultimo!==null){
      var j=i+1;while(j<elevaciones.length&&isNaN(elevaciones[j]))j++;
      if(j<elevaciones.length){
        var ini=ultimo,fin=elevaciones[j];
        for(var k=i;k<j;k++)elevaciones[k]=ini+(fin-ini)*(k-i+1)/(j-i+1);
      }else{elevaciones[i]=ultimo}
    }
  }
  // Dibujar canvas
  dibujarPerfil(puntos,elevaciones,dist,perfilDest);
}
function dibujarPerfil(puntos,elev,dist,dest){
  var cv=$("perfilCanvas"),ctx=cv.getContext("2d");
  var dpr=Math.min(2,window.devicePixelRatio||1);
  var W=Math.min(innerWidth-32,700),H=220;
  cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+"px";cv.style.height=H+"px";
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,W,H);
  // Encontrar min/max elevación
  var vals=elev.filter(function(v){return isFinite(v)});
  if(!vals.length){$("perfilInfo").textContent="No hay datos de elevación";return}
  var min=Math.min(...vals),max=Math.max(...vals);
  var rango=max-min||100;
  var margen=Math.max(20,rango*0.1);
  min-=margen;max+=margen;
  var x0=50,x1=W-20,y0=H-30,y1=20;
  // Ejes
  ctx.strokeStyle="rgba(255,255,255,.3)";
  ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y0);ctx.stroke(); // X
  ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x0,y1);ctx.stroke(); // Y
  // Etiquetas Y
  ctx.fillStyle="rgba(255,255,255,.7)";ctx.font="11px system-ui";ctx.textAlign="right";ctx.textBaseline="middle";
  for(var i=0;i<=4;i++){
    var v=min+(max-min)*i/4,y=y0-(y0-y1)*i/4;
    ctx.fillText(Math.round(v)+" m",x0-6,y);
  }
  // Etiquetas X
  ctx.textAlign="center";ctx.textBaseline="top";
  for(var i=0;i<=5;i++){
    var d=dist*i/5,x=x0+(x1-x0)*i/5;
    ctx.fillText((d<1?Math.round(d*1000)+" m":d.toFixed(1)+" km"),x,y0+4);
  }
  // Perfil
  ctx.strokeStyle="#34d399";ctx.lineWidth=2;ctx.lineJoin="round";ctx.lineCap="round";
  ctx.beginPath();
  var dibujado=false;
  for(var i=0;i<puntos.length;i++){
    if(!isFinite(elev[i])){dibujado=false;continue}
    var x=x0+(x1-x0)*puntos[i].d/dist;
    var y=y0-(y0-y1)*(elev[i]-min)/(max-min);
    if(dibujado)ctx.lineTo(x,y);else{ctx.moveTo(x,y);dibujado=true}
  }
  ctx.stroke();
  // Punto actual (origen)
  ctx.fillStyle="#fb7185";ctx.beginPath();ctx.arc(x0,y0-(y0-y1)*(elev[0]-min)/(max-min),5,0,2*Math.PI);ctx.fill();
  // Punto destino
  var xe=x1,ye=y0-(y0-y1)*(elev[elev.length-1]-min)/(max-min);
  ctx.fillStyle=dest.pk?"#34d399":colorDe({t:dest.t||"hamlet"});
  ctx.beginPath();ctx.arc(xe,ye,6,0,2*Math.PI);ctx.fill();
  // Detalles
  var denivel=Math.round(elev[elev.length-1]-elev[0]);
  var pendienteMax=0;
  for(var i=1;i<elev.length;i++){
    if(isFinite(elev[i])&&isFinite(elev[i-1])){
      var dx=(puntos[i].d-puntos[i-1].d)*1000,dy=elev[i]-elev[i-1];
      if(dx>0)pendienteMax=Math.max(pendienteMax,Math.abs(dy/dx)*100);
    }
  }
  $("perfilInfo").innerHTML="<b>"+esc(dest.n)+"</b> · "+(dest.k?dest.k.toFixed(1):dist.toFixed(1))+" km · Desnivel: "+(denivel>=0?"+"+denivel:denivel)+" m · Pendiente máx: "+pendienteMax.toFixed(1)+" %";
  $("perfilDetalles").innerHTML='<small>Origen: tu posición GPS ('+pos.latitude.toFixed(4)+", "+pos.longitude.toFixed(4)+')</small>';
}
if($("compartirDestino"))$("compartirDestino").onclick=compartirDestino;
if($("perfilRelieve"))$("perfilRelieve").onclick=function(){abrirPerfil()};
if($("perfilCerrar"))$("perfilCerrar").onclick=cerrarPerfil;
// ---- Rutas GPX/KML ----
var rutasDest=null;
function abrirRutas(dest){
  cerrarMas();
  rutasDest=dest||obtenerDestinoActual();
  if(!rutasDest){avisar("No hay destino para la ruta",2500);return}
  if(!pos){avisar("Necesitas ubicación GPS para generar la ruta",3000);return}
  $("rutas").hidden=false;
  actualizarRutasInfo();
}
function cerrarRutas(){$("rutas").hidden=true;rutasDest=null}
function actualizarRutasInfo(){
  if(!rutasDest||!pos)return;
  var d=dst(pos.latitude,pos.longitude,rutasDest.la,rutasDest.lo);
  $("rutasInfo").textContent="Ruta desde tu posición hasta "+rutasDest.n+" ("+(d<1?Math.round(d*1000)+" m":d.toFixed(1)+" km")+")";
}
if($("rutaMuestras"))$("rutaMuestras").oninput=function(){$("rutaMuestrasVal").textContent=this.value};
if($("rutaCancelar"))$("rutaCancelar").onclick=cerrarRutas;
if($("rutasCerrar"))$("rutasCerrar").onclick=cerrarRutas;
if($("rutaGenerar"))$("rutaGenerar").onclick=async function(){
  if(!rutasDest||!pos){avisar("Faltan datos",2000);return}
  var fmt=$("rutaFormato").value,n=parseInt($("rutaMuestras").value),incluirElev=$("rutaIncluirElev").checked;
  var la1=pos.latitude,lo1=pos.longitude,la2=rutasDest.la,lo2=rutasDest.lo;
  var puntos=[];
  for(var i=0;i<=n;i++){
    var t=i/n;
    puntos.push({la:la1+t*(la2-la1),lo:lo1+t*(lo2-lo1),d:dst(la1,lo1,la1+t*(la2-la1),lo1+t*(lo2-lo1))});
  }
  var elevaciones=[];
  if(incluirElev){
    var lats=puntos.map(function(p){return p.la.toFixed(5)}),lons=puntos.map(function(p){return p.lo.toFixed(5)});
    var CHUNK=50;
    for(var i=0;i<lats.length;i+=CHUNK){
      var al=await altitudes(lats.slice(i,i+CHUNK),lons.slice(i,i+CHUNK));
      if(al&&al.h)elevaciones.push(...al.h);
      else elevaciones.push(...new Array(Math.min(CHUNK,lats.length-i)).fill(null));
    }
  }
  var contenido="";
  if(fmt==="gpx"){
    contenido='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="¿Qué pueblo es?" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>'+esc(rutasDest.n)+'</name><trkseg>\n';
    puntos.forEach(function(p,i){
      contenido+='<trkpt lat="'+p.la.toFixed(6)+'" lon="'+p.lo.toFixed(6)+'">';
      if(incluirElev&&elevaciones[i]!==null)contenido+='<ele>'+Math.round(elevaciones[i])+'</ele>';
      contenido+='</trkpt>\n';
    });
    contenido+='</trkseg></trk></gpx>';
  }else{
    contenido='<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document><name>'+esc(rutasDest.n)+'</name>\n<Placemark><name>'+esc(rutasDest.n)+'</name><LineString><tessellate>1</tessellate><coordinates>\n';
    puntos.forEach(function(p,i){
      contenido+=p.lo.toFixed(6)+','+p.la.toFixed(6)+(incluirElev&&elevaciones[i]!==null?','+Math.round(elevaciones[i]):'')+'\n';
    });
    contenido+='</coordinates></LineString></Placemark></Document></kml>';
  }
  var blob=new Blob([contenido],{type:fmt==="gpx"?"application/gpx+xml":"application/vnd.google-earth.kml+xml"});
  var url=URL.createObjectURL(blob);
  var a=document.createElement("a");
  a.download=rutasDest.n.replace(/[^a-z0-9]/gi,"_")+"."+fmt;
  a.href=url;document.body.appendChild(a);a.click();document.body.removeChild(a);
  URL.revokeObjectURL(url);
  avisar("Ruta "+fmt.toUpperCase()+" descargada",2500);
  cerrarRutas();
};
if($("masRutas"))$("masRutas").onclick=function(){abrirRutas()};
// ---- Modo Copiloto ----
var copilotoActivo=false,copilotoWatch=null,copilotoUltAviso=null,copilotoUltRumbo=null,copilotoVoz=null;
function abrirCopiloto(dest){
  cerrarMas();
  var d=dest||obtenerDestinoActual();
  if(!d){avisar("No hay destino para el copiloto",2500);return}
  if(!pos){avisar("Necesitas ubicación GPS",3000);return}
  if(!("speechSynthesis" in window)){avisar("Tu navegador no soporta síntesis de voz",3000);return}
  // Cargar voces
  var voces=speechSynthesis.getVoices();
  if(!voces.length){
    speechSynthesis.onvoiceschanged=function(){
      cargarVocesCopiloto();speechSynthesis.onvoiceschanged=null;
    };
  }else{cargarVocesCopiloto()}
  $("copiloto").hidden=false;
  copilotoDest=d;
  actualizarCopilotoUI(d);
}
function cargarVocesCopiloto(){
  var voces=speechSynthesis.getVoices().filter(function(v){return v.lang.startsWith("es")});
  var sel=$("copVoz");sel.innerHTML="";
  voces.forEach(function(v){var o=document.createElement("option");o.value=v.name;o.textContent=v.name+(v.default?" (por defecto)":"");sel.appendChild(o)});
  if(!voces.length){var o=document.createElement("option");o.value="";o.textContent="Sin voces en español";sel.appendChild(o)}
}
function actualizarCopilotoUI(dest){
  if(!dest||!pos)return;
  var rumboDest=brg(pos.latitude,pos.longitude,dest.la,dest.lo);
  var dist=dst(pos.latitude,pos.longitude,dest.la,dest.lo);
  $("copDestino").textContent=dest.n+(dest.pk?" (pico)":"");
  $("copDist").textContent=(dist<1?Math.round(dist*1000)+" m":dist.toFixed(1)+" km");
  $("copRumbo").textContent="Rumbo "+Math.round(rumboDest)+"° "+puntoCardinal(rumboDest);
  // Dibujar flecha en canvas
  var cv=$("copCanvas"),ctx=cv.getContext("2d"),W=200,H=200;
  cv.width=W;cv.height=H;
  var ang=(rumboDest-rumboC())*Math.PI/180;
  ctx.clearRect(0,0,W,H);
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-ang);
  ctx.fillStyle="#34d399";ctx.beginPath();ctx.moveTo(0,-70);ctx.lineTo(-20,20);ctx.lineTo(20,20);ctx.closePath();ctx.fill();
  ctx.restore();
}
function hablar(txt){
  if(!copilotoActivo)return;
  var u=new SpeechSynthesisUtterance(txt);
  u.lang="es-ES";
  var vozSel=$("copVoz").value;
  if(vozSel){var v=speechSynthesis.getVoices().find(function(v){return v.name===vozSel});if(v)u.voice=v}
  u.rate=1;u.pitch=1;u.volume=1;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
function copilotoLoop(){
  if(!copilotoActivo||!pos||!copilotoDest)return;
  var dest=copilotoDest;
  var rumboDest=brg(pos.latitude,pos.longitude,dest.la,dest.lo);
  var dist=dst(pos.latitude,pos.longitude,dest.la,dest.lo);
  var intervalo=parseInt($("copIntervalo").value);
  var soloGiros=$("copSoloGiros").checked;
  var diffRumbo=copilotoUltRumbo===null?999:Math.abs(envolver(rumboDest-copilotoUltRumbo));
  var avisarAhora=copilotoUltAviso===null||Math.abs(dist*1000-copilotoUltAviso)>=intervalo||(soloGiros&&diffRumbo>30);
  if(avisarAhora){
    var dir=puntoCardinal(rumboDest);
    var msg="Hacia "+dest.n+", "+(dist<1?Math.round(dist*1000)+" metros":dist.toFixed(1)+" kilómetros")+", rumbo "+Math.round(rumboDest)+" grados, "+dir;
    hablar(msg);
    copilotoUltAviso=dist*1000;
    copilotoUltRumbo=rumboDest;
  }
  actualizarCopilotoUI(dest);
}
function iniciarCopiloto(){
  var dest=copilotoDest||obtenerDestinoActual();
  if(!dest||!pos){avisar("No hay destino ni posición",2500);return}
  copilotoDest=dest;
  copilotoActivo=true;
  copilotoUltAviso=null;copilotoUltRumbo=null;
  $("copIniciar").hidden=true;$("copDetener").hidden=false;
  copilotoWatch=navigator.geolocation.watchPosition(function(p){
    pos={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,altitude:p.coords.altitude,timestamp:p.timestamp};
    copilotoLoop();
  },function(e){avisar("Error GPS copiloto: "+msgSinUbic(e),3000)},{enableHighAccuracy:true,timeout:15000,maximumAge:5000});
  // Wake lock para mantener pantalla encendida
  if("wakeLock" in navigator){
    navigator.wakeLock.request("screen").then(function(wl){if(copilotoActivo)copilotoWakeLock=wl;else wl.release()}).catch(function(){});
  }
  copilotoLoop();
  avisar("Copiloto iniciado hacia "+dest.n,3000);
}
function detenerCopiloto(silencioso){
  copilotoActivo=false;
  if(copilotoWatch!==null){navigator.geolocation.clearWatch(copilotoWatch);copilotoWatch=null}
  if(copilotoWakeLock){copilotoWakeLock.release().catch(nada);copilotoWakeLock=null}
  if("speechSynthesis" in window)speechSynthesis.cancel();
  $("copIniciar").hidden=false;$("copDetener").hidden=true;
  if(!silencioso)avisar("Copiloto detenido",2000);
}
var copilotoDest=null,copilotoWakeLock=null;
if($("copIniciar"))$("copIniciar").onclick=iniciarCopiloto;
if($("copDetener"))$("copDetener").onclick=detenerCopiloto;
if($("copilotoCerrar"))$("copilotoCerrar").onclick=function(){detenerCopiloto();$("copiloto").hidden=true};
if($("masCopiloto"))$("masCopiloto").onclick=function(){abrirCopiloto()};
// ---- Rumbo: filtro One-Euro ----
// Antes: media movil fija (alpha 0,2), que suavizaba igual estando parado que girando:
// dejaba 0,68° de temblor parado y 5,8° de retraso a 90°/s. Con One-Euro el corte sube
// con la velocidad real del giro, asi que filtra mas parado y casi nada al girar.
// Constantes medidas con una simulacion del sensor (tests/rumbo.js): 0,11° y 1,5°.
// El salto aislado de mas de OEF_SALTO grados se descarta salvo que la muestra
// siguiente lo confirme: asi una interferencia magnetica no arrastra el rumbo.
var OEF_MIN=1.5,OEF_BETA=0.10,OEF_DCUT=1.0,OEF_SALTO=15,OEF_CONF=8,OEF_HUECO=0.3;
var smRaw=null,smDx=0,smT=0,smPend=null,hdRaw=null;
function setH(n){
  n=((n%360)+360)%360;
  hdRaw=n; // rumbo sin filtrar: el estabilizador mueve la imagen con la diferencia
  var t=Date.now();
  if(sm===null||smRaw===null){
    sm=n;smRaw=n;smDx=0;smT=t;smPend=null;hd=n;
  }else{
    var dt=(t-smT)/1000;smT=t;
    if(dt>OEF_HUECO){
      // Hueco largo (pantalla apagada, pestaña en segundo plano): no hay nada que filtrar
      sm=n;smRaw=n;smDx=0;smPend=null;hd=n;
    }else{
      dt=Math.max(1/240,dt);
      var d=((n-sm+540)%360)-180;
      if(Math.abs(d)>OEF_SALTO){
        if(smPend===null||Math.abs(((n-smPend+540)%360)-180)>=OEF_CONF){smPend=n}
        else{sm=n;smRaw=n;smDx=0;smPend=null;hd=sm}
      }else{
        smPend=null;
        var dRaw=((n-smRaw+540)%360)-180;smRaw=n;
        var aD=1/(1+1/(2*Math.PI*OEF_DCUT*dt));
        smDx=aD*(dRaw/dt)+(1-aD)*smDx;
        var cut=OEF_MIN+OEF_BETA*Math.abs(smDx);
        var a=1/(1+1/(2*Math.PI*cut*dt));
        sm=(sm+a*d+360)%360;hd=sm;
      }
    }
  }
  estabilizar();
  if(t-tp>100){tp=t;pintar()}
}
// Cabeceo filtrado con las mismas ideas que el rumbo (One-Euro): frena el temblor
// cuando el móvil está quieto y sigue casi sin retraso cuando se inclina a propósito.
// `pit` sigue siendo el valor instantáneo (para la captura del horizonte y los avisos)
// y `pitF` es el que usan las etiquetas y el estabilizador.
var pitF=0,pitV=0,pitT=0;
function setPit(v){
  v=Math.max(-90,Math.min(90,v));
  var t=Date.now();
  if(!pitT){pit=v;pitF=v;pitV=0;pitT=t;return}
  var dt=(t-pitT)/1000;pitT=t;
  if(dt>OEF_HUECO){pit=v;pitF=v;pitV=0;return}
  dt=Math.max(1/240,dt);
  var dRaw=v-pit;
  pitV=0.8*pitV+0.2*(dRaw/dt);
  var cut=OEF_MIN+OEF_BETA*Math.abs(pitV);
  var a=1/(1+1/(2*Math.PI*cut*dt));
  pitF+=a*(v-pitF);
  pit=v;
}
var oriAbs=false,oriN=0,oriNorte=false,oriT0=0;
var oriVence=0;
function onOri(e){
  // Hay navegadores sin sensor que disparan los eventos con valores vacíos: esos no cuentan
  var hayDatos=Number.isFinite(e.webkitCompassHeading)||(Number.isFinite(e.alpha)&&Number.isFinite(e.beta)&&Number.isFinite(e.gamma));
  if(!hayDatos)return;
  oriN++;
  var abs=e.type==="deviceorientationabsolute"||e.absolute===true;
  if(Number.isFinite(e.webkitCompassHeading)||abs){
    if(!oriNorte){sm=null;smRaw=null;smPend=null}
    oriNorte=true;
    oriUltima=Date.now();
    clearTimeout(oriVence);
    oriVence=setTimeout(pintar,8050);
  }
  if(typeof e.beta==="number")setPit(e.beta-90);
  if(typeof e.webkitCompassAccuracy==="number")prec=e.webkitCompassAccuracy;
  if(ochoActivo)actOcho();
  if(Number.isFinite(e.webkitCompassHeading)){setH(e.webkitCompassHeading);return}
  // Android: si hay evento absoluto con datos, ignoro el relativo (su alpha no apunta al norte y mezclarlos hace saltar el rumbo)
  if(abs)oriAbs=true;
  else if(oriAbs)return;
  var a=e.alpha*R,b=e.beta*R,g=e.gamma*R;
  var rA=-Math.cos(a)*Math.sin(g)-Math.sin(a)*Math.sin(b)*Math.cos(g);
  var rB=-Math.sin(a)*Math.sin(g)+Math.cos(a)*Math.sin(b)*Math.cos(g);
  setH((Math.atan2(rA,rB)/R+360)%360);
}
var cargando=false,ultimo=null,intento=0;
// ¿Hay pueblos descargados alrededor? (al menos 3 a menos de 20 km)
function cercaBD(la,lo){
  var n=0,dLa=20/111,dLo=20/(111*Math.max(0.2,Math.cos(la*R)));
  for(var i=0;i<BD.length;i++){var p=BD[i];if(Math.abs(p[1]-la)<dLa&&Math.abs(p[2]-lo)<dLo&&dst(la,lo,p[1],p[2])<=20&&++n>=3)return true}
  return false;
}
async function masPueblos(){
  if(BD){
    if(!BDlisto){P=unir();BDlisto=true}
    // Dentro de la base incluida (o sin conexión) basta la base local; fuera de ellas, pido a OpenStreetMap
    if(cercaBD(pos.latitude,pos.longitude)||navigator.onLine===false){ultimo={la:pos.latitude,lo:pos.longitude};return}
  }
  if(cargando||Date.now()-intento<15000)return;
  cargando=true;intento=Date.now();
  // Prueba varios servidores y radios hasta que uno responda
  var intentos=[["https://overpass.private.coffee/api/interpreter",12000,"city|town|village|hamlet"],["https://overpass-api.de/api/interpreter",30000,"city|town|village"]];
  var ok=false;
  var consulta={la:pos.latitude,lo:pos.longitude};
  for(var t=0;t<intentos.length&&!ok;t++){
    try{
      var q='[out:json][timeout:30];(node["place"~"'+intentos[t][2]+'"]["name"](around:'+intentos[t][1]+','+consulta.la+','+consulta.lo+');'+(t<2?'node["place"="isolated_dwelling"]["name"](around:20000,'+consulta.la+','+consulta.lo+');':'')+');out;';
      var j=await fetchT(intentos[t][0],{method:"POST",body:new URLSearchParams({data:q})},40000,function(r){return r.json()});
      if(!pos||dst(consulta.la,consulta.lo,pos.latitude,pos.longitude)>30)break;
      if(!Array.isArray(j.elements)||!j.elements.length||j.remark)throw new Error("Overpass no devolvió localidades válidas");
      ultimo=consulta;
      P=fusionar(j.elements.filter(function(e){return e.tags&&e.tags.name}).map(function(e){return[e.tags.name,e.lat,e.lon,e.tags.place]}),unir());
      ok=true;
    }catch(e){}
  }
  $("info").textContent=ok?"Datos: "+P.length+" localidades cargadas (OpenStreetMap"+(BD?" + base local":"")+")":BD?"Fuera de la base incluida y sin respuesta de OpenStreetMap: solo uso los pueblos que ya tengo.":"Datos: solo "+P.length+" localidades de la lista básica (no se pudo usar OpenStreetMap)";
  cargando=false;
}
var camBusy=false,camErr="",camSes=0;
// Estado del permiso de cámara para esta web ('granted', 'denied', 'prompt' o ""
// si el navegador no lo sabe decir). Sirve para explicar dónde está el bloqueo.
async function estadoPermisoCamara(){
  try{
    if(!navigator.permissions||!navigator.permissions.query)return "";
    var p=await navigator.permissions.query({name:"camera"});
    return (p&&p.state)||"";
  }catch(e){return ""}
}
function entornoCamara(){
  try{
    if(window.AndroidApp)return "app";
    if(navigator.standalone)return "instalada";
    if(window.matchMedia&&matchMedia("(display-mode: standalone)").matches)return "instalada";
    if(window.matchMedia&&matchMedia("(display-mode: minimal-ui)").matches)return "instalada";
    var ua=navigator.userAgent||"";
    // Navegadores dentro de otra app: no dejan cambiar permisos ni suelen tener barra
    if(/FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|; wv\)/i.test(ua))return "dentro";
  }catch(e){}
  return "navegador";
}
// Fabricante del móvil (solo para afinar el aviso de la cámara; no cambia nada más)
function fabricante(){
  try{
    var ua=navigator.userAgent||"";
    if(/Xiaomi|Redmi|POCO|MIUI|HyperOS/i.test(ua))return "xiaomi";
    if(/Huawei|HONOR|HarmonyOS/i.test(ua))return "huawei";
    if(/Samsung|SM-[A-Z]/i.test(ua))return "samsung";
    if(/OPPO|Realme|ColorOS/i.test(ua))return "oppo";
    if(/vivo|OriginOS/i.test(ua))return "vivo";
  }catch(e){}
  return "generico";
}
function pistaFabricante(){
  var f=fabricante();
  if(f==="xiaomi")return " En Xiaomi, revisa también Ajustes > Privacidad > Cámara y la app Seguridad.";
  if(f==="huawei")return " En Huawei, revisa Ajustes > Aplicaciones > Chrome > Permisos y el gestor de aplicaciones.";
  if(f==="samsung")return " En Samsung, revisa Ajustes > Aplicaciones > Chrome > Permisos.";
  if(f==="oppo")return " En Oppo/Realme, revisa Ajustes > Privacidad > Gestor de permisos.";
  if(f==="vivo")return " En Vivo, revisa Ajustes > Privacidad > Permisos de aplicaciones.";
  return "";
}
function mensajeCamara(e,estado){
  var n=e&&e.name?e.name:"";
  if(n==="NotAllowedError"||n==="SecurityError"){
    // Los permisos ya se pidieron al iniciar. Se explica el camino exacto según
    // cómo esté abierta la web, porque sin barra de direcciones no hay candado.
    var donde=entornoCamara();
    if(donde==="app")return "Cámara sin permiso en la app. Abre Ajustes > Aplicaciones > ¿Qué pueblo es? > Permisos y permite la cámara; al volver se enciende sola.";
    if(donde==="instalada")return "La web instalada no tiene barra de direcciones. Abre Chrome, entra en pueblos.marinweb.org, toca el candado 🔒 > Permisos > Cámara > Permitir y vuelve aquí; se enciende sola."+pistaFabricante();
    if(donde==="dentro")return "Estás dentro de otra app, que no deja cambiar los permisos. Abre su menú ⋮ y elige «Abrir en Chrome»; allí permite la cámara y vuelve.";
    if(estado==="granted")return "Chrome ya tiene permiso, pero Android no deja usar la cámara a Chrome. Abre Ajustes > Aplicaciones > Chrome > Permisos > Cámara y permite; al volver se enciende sola."+pistaFabricante();
    if(estado==="denied")return "La cámara está bloqueada para esta web. Si no ves la barra de direcciones, desliza la página hacia abajo para mostrarla y toca el candado 🔒 > Permisos > Cámara > Permitir. También vale el menú ⋮ > Configuración > Configuración de sitios > Cámara."+pistaFabricante();
    return "La cámara no se ha abierto. Si no ves la barra de direcciones, desliza la página hacia abajo para mostrarla, toca el candado 🔒 y permite la cámara; se enciende sola al volver."+pistaFabricante();
  }
  if(n==="NotFoundError"||n==="OverconstrainedError")return "No se encuentra ninguna cámara en este dispositivo.";
  if(n==="NotReadableError"||n==="AbortError")return "La cámara la está usando otra aplicación. Ciérrala e inténtalo de nuevo.";
  if(n==="NoApi")return "Este navegador no permite usar la cámara.";
  return "No se pudo abrir la cámara"+(n?" ("+n+")":"")+".";
}
async function camara(keep){
  if(camBusy)return;camBusy=true;var ses=camSes;
  // Cámara trasera de fondo, para ver hacia dónde apunta la mira. Si se deniega, la mira sigue funcionando.
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw {name:"NoApi"};
    var st;
    // Pide más resolución (por defecto algunos móviles dan 640x480 y al hacer zoom se ve borroso)
    try{st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false})}
    catch(e1){st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false})}
    // Si se pulsó «Terminar» mientras se abría la cámara, la apago en vez de dejarla encendida
    if(ses!==camSes||!document.body.classList.contains("on")){st.getTracks().forEach(function(t){t.stop()});if(ses===camSes)camBusy=false;return}
    stream=st;var v=$("cam");v.srcObject=st;
    await v.play();
    if(ses!==camSes||!document.body.classList.contains("on"))return;
    pista=st.getVideoTracks()[0];
    // Detectar FOV real de la cámara
    detectarFovReal();
    var cp={};
    try{cp=pista.getCapabilities?pista.getCapabilities():{};capZoom=cp.zoom||null}catch(e){capZoom=null}
    modosFoco=cp.focusMode||[];capDist=cp.focusDistance||null;
    zMax=capZoom?capZoom.max:6;
    aplicarZoom(keep?zoom:1);
    iniciarFoco();camErr="";camBusy=false;
    // Al reintentar, hay que repintar para que el aviso y el botón desaparezcan
    try{pintar()}catch(e2){}
  }catch(e){
    if(ses!==camSes)return;
    if(st){st.getTracks().forEach(function(t){t.stop()});stream=null;pista=null;$("cam").srcObject=null}
    var est="";try{est=await estadoPermisoCamara()}catch(e3){}
    if(ses!==camSes)return;
    camBusy=false;camErr=mensajeCamara(e,est);
    try{pintar()}catch(e2){}
  }
}
// Reintentar la cámara sin salir de la vista: sirve si el móvil la tenía ocupada
// un momento (pasa en algunos Xiaomi) o si acabas de conceder el permiso.
$("camReintentar").onclick=function(){
  if(window.AndroidApp&&AndroidApp.pedirPermisos){
    // En la app Android, primero se piden los permisos: si están bloqueados,
    // el diálogo nativo lleva a los ajustes y al volver se reintenta solo.
    try{AndroidApp.pedirPermisos();return}catch(e){}
  }
  camara();
};
// En la web instalada (sin barra) se abre Chrome con la misma dirección
$("camAbrirChrome").onclick=function(){
  try{location.href="intent://pueblos.marinweb.org/#Intent;scheme=https;package=com.android.chrome;end"}catch(e){}
};

// ---- Base de datos local por provincias (IndexedDB) ----
var watchId=null,stream=null;
var BD=null,BDlisto=false,tp=0,hechas={};
// Una sola conexión reutilizada (antes se abría una por operación)
var dbP=null;
function idb(){
  if(!dbP){
    dbP=new Promise(function(res,rej){
      try{
        var q=indexedDB.open("pueblos",1);
        q.onupgradeneeded=function(){q.result.createObjectStore("kv")};
        q.onsuccess=function(){var d=q.result;d.onversionchange=function(){d.close();dbP=null};res(d)};
        q.onerror=function(){rej(q.error)};
      }catch(e){
        // Safari Private Browsing: SecurityError al abrir IndexedDB
        rej(new Error("IndexedDB no disponible: "+(e.name||e.message)));
      }
    });
    dbP.catch(function(){dbP=null});
  }
  return dbP;
}
async function bdSet(k,v){var d=await idb();return new Promise(function(res,rej){var t=d.transaction("kv","readwrite");t.objectStore("kv").put(v,k);t.oncomplete=function(){res()};t.onerror=function(){rej(t.error)};t.onabort=function(){rej(t.error)}})}
async function bdGet(k){var d=await idb();return new Promise(function(res,rej){var q=d.transaction("kv").objectStore("kv").get(k);q.onsuccess=function(){res(q.result)};q.onerror=function(){rej(q.error)}})}
async function bdDel(ks){var d=await idb();return new Promise(function(res,rej){var t=d.transaction("kv","readwrite"),s=t.objectStore("kv");ks.forEach(function(k){s.delete(k)});t.oncomplete=function(){res()};t.onerror=function(){rej(t.error)}})}
// Lee solo las claves con ese prefijo (el relieve guardado no se carga al abrir la app)
async function bdAll(pre){var d=await idb();return new Promise(function(res,rej){var out={};var c=d.transaction("kv").objectStore("kv").openCursor(pre?IDBKeyRange.bound(pre,pre+"\uffff"):undefined);c.onsuccess=function(){var cur=c.result;if(cur){out[cur.key]=cur.value;cur.continue()}else res(out)};c.onerror=function(){rej(c.error)}})}
function parseLineas(txt,all){
  txt.split("\n").forEach(function(l){
    var c=l.split("|");
    if(c.length<4)return;
    var la=parseFloat(c[0]),lo=parseFloat(c[1]),pl=c[c.length-1].trim(),nom=c.slice(2,-1).join("|").trim();
    if(isNaN(la)||isNaN(lo)||!nom)return;
    all[nom+"|"+la+"|"+lo]=[nom,la,lo,pl];
  });
}
// ---- Lugares añadidos a mano o desde OpenStreetMap (se guardan en el móvil) ----

// ---- Dirección al destino. La flecha se dibuja en el repintado general ----
var invActivo=false,invDest=null,invPendiente=false,invAlineadoAnt=false;
function mostrarInvFlecha(visible){
  $("invFlecha").style.display=visible?"flex":"none";
}
function activarInv(dest){
  if(!dest)return;
  resultadoOculto=false;document.body.classList.remove("resultado-cerrado");
  invDest=puntoCompleto(dest);
  if(!document.body.classList.contains("on")){
    invPendiente=true;
    cerrarBuscador();
    $("go").focus();
    iniciarConAviso();
    return;
  }
  invPendiente=false;
  invActivo=true;
  document.body.classList.add("buscando");
  cerrarBuscador();
  pintar();
}
function desactivarInv(){
  invActivo=false;invDest=null;invPendiente=false;
  if(destinoCompartido){
    destinoCompartido=null;textoSiCambio("inicioEstado","");
    var titulo=document.querySelector("#go .go1");if(titulo)titulo.textContent="Abrir visor";
  }
  document.body.classList.remove("buscando");
  mostrarInvFlecha(false);
  $("invFlecha").classList.remove("alcanzado");
  $("invPanel").classList.remove("alcanzado");
}
function puntoCardinal(grados){
  return RUMBO_PUNTOS[Math.round(grados/45)%8][1];
}
function pintarInv(){
  if(!invActivo||!invDest||!pos)return;
  var rumboDest=brg(pos.latitude,pos.longitude,invDest.la,invDest.lo);
  var distancia=dst(pos.latitude,pos.longitude,invDest.la,invDest.lo);
  var valido=rumboConfiable();
  var difAng=envolver(rumboDest-rumboC());
  var alineado=valido&&Math.abs(difAng)<=(invDest.t==="pico"?2.5:3.5);
  // UX2: vibración al alcanzar el destino
  if(alineado&&!invAlineadoAnt){
    try{navigator.vibrate(10)}catch(e){}
  }
  invAlineadoAnt=alineado;
  mostrarInvFlecha(valido);
  if(valido)$("invFlechaGirador").style.transform="rotate("+difAng+"deg)";
  textoSiCambio("invDist",fmtKm(distancia));
  textoSiCambio("invNombre",invDest.n);
  textoSiCambio("invIndicacion",!valido?"Rumbo "+Math.round(rumboDest)%360+"° "+puntoCardinal(rumboDest)+" · esperando brújula":alineado?"Destino alineado":"Gira "+(difAng<0?"a la izquierda":"a la derecha"));
  $("invFlecha").classList.toggle("alcanzado",alineado);
  $("invPanel").classList.toggle("alcanzado",alineado);
}
function textoSiCambio(id,texto){
  var el=$(id);
  if(el.textContent!==texto)el.textContent=texto;
}

var MIS=[],OSMX=[];
function leerLista(k){
  try{
    var v=JSON.parse(localStorage.getItem(k)||"[]");
    return Array.isArray(v)?v.filter(function(m){
      return m&&typeof m.n==="string"&&m.n&&isFinite(m.la)&&isFinite(m.lo);
    }):[];
  }catch(e){return[]}
}
// Una transacción protege la colección al escribir desde varias pestañas.
var claveLugares="lugaresUsuario";
// Historial de ubicaciones visitadas/identificadas
var HISTORIAL_KEY="historialUbicaciones";
var HISTORIAL_MAX=200;
function historialLeer(){
  try{
    var v=JSON.parse(localStorage.getItem(HISTORIAL_KEY)||"[]");
    return Array.isArray(v)?v.filter(function(h){
      return h&&typeof h.n==="string"&&h.n&&isFinite(h.la)&&isFinite(h.lo)&&isFinite(h.ts);
    }):[];
  }catch(e){return[]}
}
function historialGuardar(arr){
  try{localStorage.setItem(HISTORIAL_KEY,JSON.stringify(arr.slice(0,HISTORIAL_MAX)))}catch(e){}
}
function historialAgregar(lugar){
  var h=historialLeer();
  // Evitar duplicados recientes (mismo nombre y coords en 24h)
  var ahora=Date.now();
  var filtrados=h.filter(function(x){
    return !(x.n===lugar.n&&Math.abs(x.la-lugar.la)<1e-5&&Math.abs(x.lo-lugar.lo)<1e-5&&ahora-x.ts<86400000);
  });
  filtrados.unshift({n:lugar.n,la:lugar.la,lo:lugar.lo,t:lugar.t||"hamlet",pk:!!lugar.pk,e:lugar.e||null,ts:ahora});
  historialGuardar(filtrados);
}
// Carpetas/favoritos
var CARPETAS_KEY="carpetasLugares";
function carpetasLeer(){
  try{
    var v=JSON.parse(localStorage.getItem(CARPETAS_KEY)||"{}");
    return v&&typeof v==="object"?v:{};
  }catch(e){return{}}
}
function carpetasGuardar(obj){
  try{localStorage.setItem(CARPETAS_KEY,JSON.stringify(obj))}catch(e){}
}
function carpetaAgregar(nombre,lugar){
  var c=carpetasLeer();
  if(!c[nombre])c[nombre]=[];
  var clave=claveLugarUsuario(lugar);
  if(!c[nombre].some(function(l){return claveLugarUsuario(l)===clave})){c[nombre].push(lugar);carpetasGuardar(c)}
}
function carpetaQuitar(nombre,lugar){
  var c=carpetasLeer();
  if(c[nombre]){
    var clave=claveLugarUsuario(lugar);
    c[nombre]=c[nombre].filter(function(l){return claveLugarUsuario(l)!==clave});
    if(!c[nombre].length)delete c[nombre];
    carpetasGuardar(c);
  }
}
function carpetaEliminar(nombre){
  var c=carpetasLeer();delete c[nombre];carpetasGuardar(c);
}
function lugaresLegados(){
  return {mis:leerLista("misLugares"),osm:leerLista("osmExtra")};
}
function aplicarLugares(datos){
  MIS=datos.mis;OSMX=datos.osm;
  BDlisto=true;P=unir();
  busGridFirma=null;busGridPueblos=null;buscarClave=null;
  pkCentro=null;pkProx=0;
  if(verPicos)cargarPicos();
  if($("anadir").style.display==="flex")pintarLista();
  pintar();
}
async function mutarLugares(cambio){
  var db=await idb();
  var nuevos=await new Promise(function(resolve,reject){
    var t=db.transaction("kv","readwrite"),almacen=t.objectStore("kv");
    var q=almacen.get(claveLugares),datos,error;
    q.onsuccess=function(){
      try{
        datos=q.result||lugaresLegados();
        cambio(datos);
        almacen.put(datos,claveLugares);
      }catch(e){error=e;t.abort()}
    };
    t.oncomplete=function(){resolve(datos)};
    t.onabort=function(){reject(error||t.error||new Error("No se guardaron los lugares"))};
  });
  aplicarLugares(nuevos);
  try{localStorage.removeItem("misLugares");localStorage.removeItem("osmExtra")}catch(e){}
}
function claveLugarUsuario(m){
  return [normNombre(m.n),m.pk?"pico":m.t,Number(m.la).toFixed(5),Number(m.lo).toFixed(5)].join("|");
}
function nuevosLugares(actuales,entrantes){
  var claves=new Set(actuales.map(claveLugarUsuario));
  return entrantes.filter(function(m){
    var k=claveLugarUsuario(m);
    if(claves.has(k))return false;
    claves.add(k);return true;
  });
}
var normCache=new Map();
function normNombre(n){
  var k=String(n||"").toLowerCase();
  if(normCache.has(k))return normCache.get(k);
  var r=k.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim();
  if(normCache.size>=180000)normCache.delete(normCache.keys().next().value);
  normCache.set(k,r);
  return r;
}
function agregados(){return MIS.concat(OSMX)}
function misPueblos(){
  return agregados().filter(function(m){return !m.pk}).map(function(m){return[m.n,m.la,m.lo,m.t||"hamlet"]});
}
function misPicos(){
  return agregados().filter(function(m){return m.pk&&isFinite(m.e)&&m.e>0}).map(function(m){return[m.n,m.la,m.lo,m.e]});
}
MIS=leerLista("misLugares");OSMX=leerLista("osmExtra");
bdGet(claveLugares).then(function(datos){if(datos)aplicarLugares(datos)}).catch(function(){});
// Une la base local, los lugares añadidos y las ciudades de la lista básica (las que no estén ya)
function unir(){return fusionar(misPueblos(),BD||[])}
function aplicarBD(datos){
  BD=datos.length?datos:null;BDlisto=false;
  if(BD){P=unir();BDlisto=true}
  actualizarConteos();
  // Aviso a quien espere la base (por ejemplo, el buscador)
  if(alTenerBase){var f=alTenerBase;alTenerBase=null;try{f()}catch(e){}}
}
// Se avisa cuando la base de pueblos ya está lista (para el buscador y para la versión)
var alTenerBase=null;
function baseLista(){return !!(BD&&BD.length)}
function contarLocalidades(){
  // La base activa: la descargada (BD)
  var baseArr=BD&&BD.length?BD:[];
  return baseArr.length;
}
function contarPicosBase(){
  // Los picos vienen del archivo data/picos.js (PKALL). Hasta que cargue devuelve null (= cargando)
  return PKALL?PKALL.length:null;
}
// Indica la cantidad de pueblos y picos de la base de datos (pantalla principal)
function actualizarConteos(){
  var el=$("cnt");
  if(!el)return;
  if(!baseLista()){el.textContent="Localidades de España";return}
  var np=contarLocalidades(),nk=contarPicosBase();
  var t="Base de datos: "+np.toLocaleString("es-ES")+" localidades";
  if(nk===null)t+=pkBaseErr?" · picos no disponibles.":"";
  else if(nk>0)t+=" y "+nk.toLocaleString("es-ES")+" picos.";
  else t+=" · picos no disponibles.";
  el.textContent=t;
}
// Los catálogos y sus derivados se asocian a los recursos de esta edición.
var VERSION_DATOS="v71",clavesDatos=["data/pueblos.js","data/picos.js","data/relieve.bin"];
var nombreCacheDatos="que-pueblo-datos-"+VERSION_DATOS;
var bdVersion=null,limpiezaP=null,cargaBaseP=null;
function urlDatos(archivo){return new URL(archivo+"?v="+VERSION_DATOS,document.baseURI).href}
async function limpiarDatosViejos(){
  if(bdVersion!==null)return bdVersion;
  if(!limpiezaP)limpiezaP=(async function(){
    try{
      if(await bdGet("catalogoVersion")!==VERSION_DATOS){
        var antiguas=await bdAll("dem3:");
        await bdDel(["pueblosParseados","picos","elevP","demIdx3"].concat(Object.keys(antiguas)));
        await bdSet("catalogoVersion",VERSION_DATOS);
      }
      bdVersion=true;
    }catch(e){bdVersion=false}
    return bdVersion;
  })();
  return limpiezaP;
}
async function leerDatos(archivo,lector){
  var url=urlDatos(archivo);
  if(window.caches){
    try{
      var cache=await caches.open(nombreCacheDatos),guardado=await cache.match(url);
      if(guardado)return await lector(guardado);
    }catch(e){}
  }
  return fetchT(url,null,20000,lector);
}
function leerCatalogo(archivo,nombre){
  return leerDatos(archivo,function(r){return r.text()}).then(function(texto){
    var inicio=texto.indexOf("window."+nombre+"=");
    if(inicio<0)throw new Error("Formato de catálogo desconocido");
    return JSON.parse(texto.slice(texto.indexOf("=",inicio)+1).trim().replace(/;$/,""));
  });
}
function cargarCatalogoPueblos(){
  if(BD)return Promise.resolve(true);
  if(!cargaBaseP)cargaBaseP=(async function(){
    var persistente=await limpiarDatosViejos();
    if(persistente){
      try{
        var guardados=await bdGet("pueblosParseados");
        if(guardados&&guardados.version===VERSION_DATOS&&guardados.d.length){aplicarBD(guardados.d);return true}
      }catch(e){}
    }
    for(var i=0;i<2;i++){
      try{
        var datos=Object.create(null);
        parseLineas(await leerCatalogo("data/pueblos.js","DATOS_PUEBLOS"),datos);
        var arr=Object.values(datos);
        if(!arr.length)throw new Error("Catálogo vacío");
        aplicarBD(arr);
        if(persistente)bdSet("pueblosParseados",{version:VERSION_DATOS,d:arr}).catch(function(){});
        return true;
      }catch(e){if(i===0&&navigator.onLine!==false)await espera(2500);else break}
    }
    textoSiCambio("cnt","Catálogo completo no disponible. Puedes reintentar desde Buscar.");
    if($("buscar").style.display==="flex"){
      buscarClave=null;
      llenarBuscarLista($("buscarTexto").value);
      textoSiCambio("buscarEstado","Catálogo completo no disponible. Mostramos los lugares de reserva.");
    }
    return false;
  })().finally(function(){cargaBaseP=null});
  return cargaBaseP;
}
function espera(ms){return new Promise(function(r){setTimeout(r,ms)})}
function salir(){cancelarInicio();clearTimeout(oriVence);clearTimeout(gpsVence);oriUltima=0;document.body.classList.remove("rumbo-listo");detenerCopiloto(true);$("copiloto").hidden=true;camErr="";camBusy=false;camSes++;iniciando=false;$("go").disabled=false;
  if(watchId!==null){navigator.geolocation.clearWatch(watchId);watchId=null}
  window.removeEventListener("deviceorientationabsolute",onOri,true);
  window.removeEventListener("deviceorientation",onOri,true);
  if(stream){stream.getTracks().forEach(function(t){t.stop()});stream=null}
  $("cam").srcObject=null;
  a2hsOcultar();
  document.body.classList.remove("on");
  document.body.classList.remove("calibrando");
  cerrarMas();
  cerrarOcho();$("cal").style.display="none";
  // Cerrar búsqueda y modo flecha
  $("buscar").style.display="none";buscarSel=null;desactivarInv();
  $("go").style.display="";
  limpiarEtq();pan=null;selVis=null;selVisT=0;resultadoOculto=false;resultadoGuardado=null;document.body.classList.remove("resultado-cerrado");hzOff=0;hzPrev=null;hzDet=null;dibujarSilueta(0);
  verPicos=false;actAldeasBtn();document.body.classList.remove("picos");$("picosb").classList.remove("act");$("picosb").setAttribute("aria-pressed","false");
  zoom=1;pista=null;capZoom=null;modosFoco=[];capDist=null;clearTimeout(tFoco);$("fdw").className="";stabX=0;stabY=0;stabEsc=1;aplicarTransformCam();$("zval").textContent=fmtZoom(1);clearTimeout(tToast);clearTimeout(tCons);$("toast").className="";$("calbtn").classList.remove("pista");$("conf").style.display="none";
  panGen++;panEnCurso=false;
  pos=null;sm=null;smRaw=null;smDx=0;smPend=null;hdRaw=null;pitF=0;pitV=0;pitT=0;oriN=0;oriNorte=false;oriAbs=false;oriT0=0;modoCoche=false;velAlta=0;velBaja=0;rumboGPS=null;pantallaEncendida(false);
  posFuente="";posFecha=0;
  // Limpiar última posición y posición elegida
  ultimaPos=null;posElegida=null;
  cintaC="";if($("cintaRumbo"))$("cintaRumbo").innerHTML="";
  $("rumbo").textContent="";$("mejor").textContent="";$("mejor").style.color="";$("lista").innerHTML="";
  finToque();
  $("msg").textContent="Has terminado: cámara, GPS y brújula apagados. Pulsa «Apuntar al horizonte» para empezar de nuevo.";
  // En la app Android se deja de usar (y se olvida) la ubicación y la cámara
  liberarPermisosAndroid();
}
// Terminar siempre pide confirmación para que un toque accidental no apague todo
function pedirTerminar(){$("conf").style.display="flex";$("confno").focus()}
$("salir").onclick=pedirTerminar;
$("confno").onclick=function(){$("conf").style.display="none"};
$("confsi").onclick=function(){$("conf").style.display="none";salir()};
function cerrar(){
  if(document.body.classList.contains("on"))salir();
  if(window.AndroidApp&&AndroidApp.cerrar){guardarVis(true);AndroidApp.cerrar();return} // app Android: cierra de verdad
  try{window.close()}catch(e){}
  $("adios").style.display="flex";
}
$("cerrar").onclick=cerrar;
var plegado=false;try{plegado=localStorage.getItem("plegado")==="1"}catch(e){}
function aplicarPlegado(){
  document.querySelector("main").classList.toggle("plegado",plegado);
  $("plegar").textContent=plegado?"▼":"▲";$("plegar").setAttribute("aria-expanded",plegado?"false":"true");
  pintar();
}
$("plegar").onclick=function(){plegado=!plegado;try{localStorage.setItem("plegado",plegado?"1":"0")}catch(e){}aplicarPlegado()};
aplicarPlegado();
// El botón se ve siempre. En la app Android cierra de verdad; en iPhone y navegadores una web no puede cerrarse sola,
// así que apaga cámara, GPS y brújula y muestra cómo quitar la app
function botonSalir(){$("cerrar").style.display=""}
botonSalir();window.addEventListener("load",botonSalir);
$("volver").onclick=function(){$("adios").style.display="none"};
// ---- Calibración de la brújula y filtro de aldeas ----
var off=0,verAldeas=false,prec=null,calList=[];
try{var so=parseFloat(localStorage.getItem("off"));if(!isNaN(so))off=so}catch(e){}
var tab={};
try{var st0=JSON.parse(localStorage.getItem("tab")||"{}");if(st0&&typeof st0==="object")tab=st0}catch(e){}
function brujulaCalibrada(){return !!(off||Object.keys(tab).length||ocho8)}
function guardarOff(){try{localStorage.setItem("off",String(off));localStorage.setItem("tab",JSON.stringify(tab))}catch(e){}}
function recargarCalibracion(){
  try{var so=parseFloat(localStorage.getItem("off"));if(!isNaN(so))off=so}catch(e){}
  try{var st0=JSON.parse(localStorage.getItem("tab")||"{}");if(st0&&typeof st0==="object")tab=st0}catch(e){}
}
function ponerTab(h,o){tab[Math.round(((h%360)+360)%360/45)%8]={o:o,n:1}}
// Corrección de brújula para el rumbo h: mezcla lo aprendido en cada dirección (0°, 45°, 90°…); lejos de lo aprendido vale el ajuste global
function offPara(h){
  var ks=Object.keys(tab);
  if(!ks.length)return off;
  var sw=0,so=0,w;
  ks.forEach(function(k){w=1/Math.pow(dif(h,k*45)+10,2);sw+=w;so+=w*tab[k].o});
  w=1/Math.pow(100,2);sw+=w;so+=w*off;
  return so/sw;
}
function maxDif(a){var m=0;for(var i=1;i<a.length;i++)m=Math.max(m,dif(a[i],a[0]));return m}
// Tres filtros excluyentes: «Picos», «Solo pueblos» (por defecto, en verde) y «Con aldeas».
// Tocar «Solo pueblos» o «Con aldeas» apaga «Picos» directamente, sin tener que ir a apagarlo.
$("soloPueblos").onclick=function(){
  fijarPicos(false);
  verAldeas=false;actAldeasBtn();pintar();
};
$("conAldeas").onclick=function(){
  fijarPicos(false);
  verAldeas=true;actAldeasBtn();pintar();
};
function llenarCal(){
  if(!pos)return;
  // Ordenada por cercanía a la mira. Se mide con el rumbo bruto (sin la corrección
  // guardada): si la calibración está mal, la lista no repite el mismo error.
  var hc=hd+declinacion();
  calList=P.filter(function(p){return p[3]!=="hamlet"&&p[3]!=="isolated_dwelling"}).map(function(p){return{n:p[0],la:p[1],lo:p[2],k:dst(pos.latitude,pos.longitude,p[1],p[2])}}).filter(function(p){return p.k>0.5&&p.k<25}).sort(function(a,b){return (Math.round(dif(brg(pos.latitude,pos.longitude,a.la,a.lo),hc)/2)-Math.round(dif(brg(pos.latitude,pos.longitude,b.la,b.lo),hc)/2))||(a.k-b.k)}).slice(0,120);
  $("calsel").innerHTML=calList.map(function(p,i){return '<option value="'+i+'">'+esc(p.n)+' · '+p.k.toFixed(0)+' km</option>'}).join("");
  if(!calList.length)$("calsel").innerHTML='<option value="">No hay pueblos a menos de 25 km</option>';
  calPend=null;
}
var calVivoSnap=null,calVivoDelta=0;
function fmtCalVivo(d){
  var v=Math.round(d*10)/10;
  var s=Math.abs(v%1)<1e-6?String(Math.round(v)):v.toFixed(1).replace(".",",");
  return (v>0?"+":"")+s+"°";
}
function reiniciarVivo(){
  var cp={};
  Object.keys(tab).forEach(function(k){cp[k]={o:tab[k].o,n:tab[k].n}});
  calVivoSnap={off:off,tab:cp,hzOff:hzOff};
  calVivoDelta=0;
  if($("calVivoRange"))$("calVivoRange").value="0";
  if($("calVivoVal"))$("calVivoVal").textContent="0°";
  if($("calMetodos"))$("calMetodos").hidden=true;
  if($("calMasToggle")){$("calMasToggle").setAttribute("aria-expanded","false");$("calMasToggle").textContent="Métodos ▾"}
}
function aplicarVivo(delta){
  if(!calVivoSnap)reiniciarVivo();
  calVivoDelta=Math.max(-25,Math.min(25,Math.round(delta*2)/2));
  off=envolver(calVivoSnap.off-calVivoDelta);
  tab={};
  Object.keys(calVivoSnap.tab).forEach(function(k){
    tab[k]={o:envolver(calVivoSnap.tab[k].o-calVivoDelta),n:calVivoSnap.tab[k].n};
  });
  hzOff=0;hzPrev=null;hzDet=null;
  if($("calVivoRange"))$("calVivoRange").value=String(calVivoDelta);
  if($("calVivoVal"))$("calVivoVal").textContent=fmtCalVivo(calVivoDelta);
  $("calst").textContent="";
  pintar();
}
var resultadoGuardado=null;
function cerrarResultado(){
  resultadoGuardado=puntoCompleto(obtenerDestinoActual());
  finToque();selVis=null;selVisT=0;resultadoOculto=true;
  document.body.classList.add("resultado-cerrado");
  $("reabrirVisor").setAttribute("aria-expanded","false");
  actualizarBotonesDestino();pintar();
}
function reabrirResultado(){
  finToque();
  if(resultadoGuardado){
    if(resultadoGuardado.pk)tapPico=resultadoGuardado;else tapSel=resultadoGuardado;
  }
  resultadoOculto=false;document.body.classList.remove("resultado-cerrado");
  $("reabrirVisor").setAttribute("aria-expanded","true");
  actualizarBotonesDestino();pintar();
}
function abrirCalibracion(){
  if(!pos)return;
  cerrarMas();
  // Hasta 25 km: sirve para calibrar con un pueblo o montaña que se vea a lo lejos
  // (Atarfe, por ejemplo). En zonas muy densas se listan los 120 más cercanos.
  // La lista va ordenada por cercanía a la mira: el primero es el que está delante.
  llenarCal();
  calAnd=null;cal2={b:null,o:null};calPend=null;$("calst").textContent="";
  reiniciarVivo();
  calVista(0);
  var cd=declinacion();
  $("caldecl").textContent="Declinación magnética (WMM2025): "+fmtDec(cd)+". Se aplica sola al rumbo.";
  document.body.classList.add("calibrando");
  $("cal").style.display="block";
  ajustarMira();
}
$("calbtn").onclick=abrirCalibracion;
if($("ajustarRapido"))$("ajustarRapido").onclick=abrirCalibracion;
if($("cerrarVisor"))$("cerrarVisor").onclick=cerrarResultado;
if($("reabrirVisor"))$("reabrirVisor").onclick=reabrirResultado;
if($("eCal"))$("eCal").onclick=abrirCalibracion;
if($("eBrj"))$("eBrj").onclick=function(){
  if(prec!==null&&(prec<0||prec>20)){abrirCalibracion();calVista(3);return}
  avisar(!rumboConfiable()?"No hay un rumbo fiable. Mantén el móvil en vertical.":prec!==null?"Brújula con precisión ±"+Math.round(prec)+"°":"Brújula activa",3000);
};
if($("eGps"))$("eGps").onclick=function(){
  avisar(pos&&typeof pos.accuracy==="number"?"📍 Ubicación activa (±"+Math.round(pos.accuracy)+" m)":"📍 Buscando señal de ubicación…",3000);
};
// Menú de métodos: cada opción abre su propia vista con los pasos
// Con el panel de calibración abierto, la mira sube al centro del hueco libre solo si el panel llega cerca del centro.
function ajustarMira(){
  var cal=$("cal"),m=$("mira");
  if(cal.style.display!=="block"||!document.body.classList.contains("on")){m.style.top="";return}
  var topPanel=cal.getBoundingClientRect().top;
  if(topPanel>=innerHeight*0.5+44){m.style.top="";return}
  var hb=document.querySelector("main").getBoundingClientRect().bottom+28;
  var y=Math.min(Math.max((hb+topPanel)/2,hb+44),topPanel-44);
  if(y>hb)m.style.top=Math.round(y)+"px";else m.style.top="";
}
if(window.ResizeObserver)new ResizeObserver(ajustarMira).observe($("cal"));
window.addEventListener("resize",ajustarMira);
function calVista(v){
  ["calmenu","calv1","calv2","calv3","calv4","calv5"].forEach(function(id,i){$(id).style.display=(i===v)?"block":"none"});
  if(v===1)llenarCal();
  if(v===5){$("fovr").value=String(Math.round(FOVL*10)/10);$("fovv").textContent=fmtFov(FOVL)}
  $("cal").className=v===0?"menu":"";
  ajustarMira();
  ochoActivo=(v===3);
  calAnd=null;cal2={b:null,o:null};calPend=null;$("calst").textContent="";
  if(v===3)actOcho();
}
[1,2,3,4,5].forEach(function(n){$("cm"+n).onclick=function(){calVista(n)}});
[].forEach.call(document.querySelectorAll("#cal .cback"),function(b){b.onclick=function(){calVista(0)}});
if($("calMasToggle"))$("calMasToggle").onclick=function(){
  var m=$("calMetodos");if(!m)return;
  var ab=m.hidden;
  m.hidden=!ab;
  this.setAttribute("aria-expanded",ab?"true":"false");
  this.textContent=ab?"Métodos ▴":"Métodos ▾";
  ajustarMira();
};
if($("calVivoRange"))$("calVivoRange").oninput=function(){aplicarVivo(parseFloat(this.value)||0)};
if($("calVivoMenos"))$("calVivoMenos").onclick=function(){aplicarVivo(calVivoDelta-1)};
if($("calVivoMas"))$("calVivoMas").onclick=function(){aplicarVivo(calVivoDelta+1)};
if($("calVivoDeshacer"))$("calVivoDeshacer").onclick=function(){
  if(!calVivoSnap)return;
  off=calVivoSnap.off;
  tab={};
  Object.keys(calVivoSnap.tab).forEach(function(k){tab[k]={o:calVivoSnap.tab[k].o,n:calVivoSnap.tab[k].n}});
  hzOff=calVivoSnap.hzOff||0;hzPrev=null;
  calVivoDelta=0;
  $("calVivoRange").value="0";
  $("calVivoVal").textContent="0°";
  $("calst").textContent="Ajuste deshecho.";
  pintar();
};
if($("calVivoOk"))$("calVivoOk").onclick=function(){
  hzOff=0;hzPrev=null;hzDet=null;
  guardarOff();
  var d=calVivoDelta;
  calVivoSnap=null;calVivoDelta=0;
  $("calst").textContent="";
  document.body.classList.remove("calibrando");
  $("cal").style.display="none";
  ajustarMira();
  pintar();
  if(d!==0)avisar("🎯 Puntería ajustada ("+fmtCalVivo(d)+")",3000);
};
var calAnd=null,cal2={b:null,o:null},calPend=null;
calVista(0);
$("fovr").oninput=function(){fijarFov(parseFloat(this.value))};
$("fovdef").onclick=function(){fijarFov(FOVDEF)};
function envolver(x){return ((x%360)+540)%360-180}
function fmtOff(o){return (o>0?"+":"")+Math.round(o)+"°"}
function fmtDec(o){return (o>0?"+":"")+o.toFixed(1).replace(".",",")+"°"}
// ---- Declinación magnética: modelo WMM2025 de la NOAA (válido 2025–2030) ----
// La brújula del móvil da el norte magnético y los pueblos se miden respecto al
// norte geográfico. Hasta ahora el desfase se aprendía con el GPS; ahora se aplica
// el modelo WMM2025, que en España vale entre +0,4° y +1,1° (2025–2030).
// Coeficientes g/h del modelo principal y su variación anual (nT y nT/año).
var WMM_G=[
[0,0,0,0,0,0,0,0,0,0,0,0,0],
[-29351.8,-1410.8,0,0,0,0,0,0,0,0,0,0,0],
[-2556.6,2951.1,1649.3,0,0,0,0,0,0,0,0,0,0],
[1361.0,-2404.1,1243.8,453.6,0,0,0,0,0,0,0,0,0],
[895.0,799.5,55.7,-281.1,12.1,0,0,0,0,0,0,0,0],
[-233.2,368.9,187.2,-138.7,-142.0,20.9,0,0,0,0,0,0,0],
[64.4,63.8,76.9,-115.7,-40.9,14.9,-60.7,0,0,0,0,0,0],
[79.5,-77.0,-8.8,59.3,15.8,2.5,-11.1,14.2,0,0,0,0,0],
[23.2,10.8,-17.5,2.0,-21.7,16.9,15.0,-16.8,0.9,0,0,0,0],
[4.6,7.8,3.0,-0.2,-2.5,-13.1,2.4,8.6,-8.7,-12.9,0,0,0],
[-1.3,-6.4,0.2,2.0,-1.0,-0.6,-0.9,1.5,0.9,-2.7,-3.9,0,0],
[2.9,-1.5,-2.5,2.4,-0.6,-0.1,-0.6,-0.1,1.1,-1.0,-0.2,2.6,0],
[-2.0,-0.2,0.3,1.2,-1.3,0.6,0.6,0.5,-0.1,-0.4,-0.2,-1.3,-0.7]
];
var WMM_H=[
[0,0,0,0,0,0,0,0,0,0,0,0,0],
[0,4545.4,0,0,0,0,0,0,0,0,0,0,0],
[0,-3133.6,-815.1,0,0,0,0,0,0,0,0,0,0],
[0,-56.6,237.5,-549.5,0,0,0,0,0,0,0,0,0],
[0,278.6,-133.9,212.0,-375.6,0,0,0,0,0,0,0,0],
[0,45.4,220.2,-122.9,43.0,106.1,0,0,0,0,0,0,0],
[0,-18.4,16.8,48.8,-59.8,10.9,72.7,0,0,0,0,0,0],
[0,-48.9,-14.4,-1.0,23.4,-7.4,-25.1,-2.3,0,0,0,0,0],
[0,7.1,-12.6,11.4,-9.7,12.7,0.7,-5.2,3.9,0,0,0,0],
[0,-24.8,12.2,8.3,-3.3,-5.2,7.2,-0.6,0.8,10.0,0,0,0],
[0,3.3,0.0,2.4,5.3,-9.1,0.4,-4.2,-3.8,0.9,-9.1,0,0],
[0,0,2.9,-0.6,0.2,0.5,-0.3,-1.2,-1.7,-2.9,-1.8,-2.3,0],
[0,-1.3,0.7,1.0,-1.4,0.0,0.6,-0.1,0.8,0.1,-1.0,0.1,0.2]
];
var WMM_DG=[
[0,0,0,0,0,0,0,0,0,0,0,0,0],
[12.0,9.7,0,0,0,0,0,0,0,0,0,0,0],
[-11.6,-5.2,-8.0,0,0,0,0,0,0,0,0,0,0],
[-1.3,-4.2,0.4,-15.6,0,0,0,0,0,0,0,0,0],
[-1.6,-2.4,-6.0,5.6,-7.0,0,0,0,0,0,0,0,0],
[0.6,1.4,0.0,0.6,2.2,0.9,0,0,0,0,0,0,0],
[-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9,0,0,0,0,0,0],
[-0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8,0,0,0,0,0],
[-0.1,0.2,0.0,0.5,-0.1,0.3,0.2,-0,0.2,0,0,0,0],
[-0,-0.1,0.1,0.3,-0.3,0,0.3,-0.1,0.1,-0.1,0,0,0],
[0.1,0.0,0.1,0.1,-0,-0.3,0,-0.1,-0.1,-0,-0,0,0],
[0,-0,0,0,0,-0.1,0,-0,-0.1,-0.1,-0.1,-0.1,0],
[0,0,-0,-0,-0,-0,0.1,-0,0,0,-0.1,-0,-0.1]
];
var WMM_DH=[
[0,0,0,0,0,0,0,0,0,0,0,0,0],
[0,-21.5,0,0,0,0,0,0,0,0,0,0,0],
[0,-27.7,-12.1,0,0,0,0,0,0,0,0,0,0],
[0,4.0,-0.3,-4.1,0,0,0,0,0,0,0,0,0],
[0,-1.1,4.1,1.6,-4.4,0,0,0,0,0,0,0,0],
[0,-0.5,2.2,0.4,1.7,1.9,0,0,0,0,0,0,0],
[0,0.3,-1.6,-0.4,0.9,0.7,0.9,0,0,0,0,0,0],
[0,0.6,0.5,-0.8,0.0,-1.0,0.6,-0.2,0,0,0,0,0],
[0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2,0,0,0,0],
[0,-0.3,0.3,-0.3,0.3,0.2,-0.1,-0.2,0.4,0.1,0,0,0],
[0,0,-0,-0.2,0.1,-0.1,0.1,0.0,-0.1,0.2,-0,0,0],
[0,-0,0.1,-0,0.1,-0,-0,0.1,-0,0,0,0,0],
[0,-0,0,-0.1,0.1,-0,-0,-0,0,-0,-0,0,-0.1]
];
// Tablas de Legendre y sus derivadas (se calculan una sola vez)
var wmmP=[],wmmDP=[],wmmRoot=[],wmmRoots=[];
(function(){
  var n,m,mm;
  for(n=0;n<=12;n++){wmmP.push(new Array(13).fill(0));wmmDP.push(new Array(13).fill(0));wmmRoot.push(0);wmmRoots.push([])}
  for(n=2;n<=12;n++)wmmRoot[n]=Math.sqrt((2*n-1)/(2*n));
  for(m=0;m<=12;m++){mm=m*m;for(n=Math.max(m+1,2);n<=12;n++)wmmRoots[m][n]=[Math.sqrt((n-1)*(n-1)-mm),1/Math.sqrt(n*n-mm)]}
})();
function wmmDecl(la,lo,hkm,anio){
  var RAD=Math.PI/180,MAX=12,yf=Math.max(0,Math.min(5,anio-2025));
  var lat=la*RAD,lon=lo*RAD,sl=Math.sin(lat),cl=Math.cos(lat);
  var a=6378.137,b=6356.7523142,r0=6371.2;
  var sr=Math.sqrt(a*a*cl*cl+b*b*sl*sl);
  var th=Math.atan2(cl*(hkm*sr+a*a),sl*(hkm*sr+b*b));
  var r=Math.sqrt(hkm*hkm+2*hkm*sr+(a*a*a*a-(a*a*a*a-b*b*b*b)*sl*sl)/(a*a-(a*a-b*b)*sl*sl));
  var c=Math.cos(th),s=Math.sin(th),invS=1/(s||1e-8),n,m;
  var P=wmmP,DP=wmmDP;
  P[0][0]=1;P[1][1]=s;DP[0][0]=0;DP[1][1]=c;P[1][0]=c;DP[1][0]=-s;
  for(n=2;n<=MAX;n++){
    P[n][n]=P[n-1][n-1]*s*wmmRoot[n];
    DP[n][n]=(DP[n-1][n-1]*s+P[n-1][n-1]*c)*wmmRoot[n];
  }
  for(m=0;m<=MAX;m++)for(n=Math.max(m+1,2);n<=MAX;n++){
    var q=wmmRoots[m][n];
    P[n][m]=(P[n-1][m]*c*(2*n-1)-P[n-2][m]*q[0])*q[1];
    DP[n][m]=((DP[n-1][m]*c-P[n-1][m]*s)*(2*n-1)-DP[n-2][m]*q[0])*q[1];
  }
  var sm=[],cm=[];
  for(m=0;m<=MAX;m++){sm[m]=Math.sin(m*lon);cm[m]=Math.cos(m*lon)}
  var BR=0,BTH=0,BPHI=0,fn0=r0/r,fn=fn0*fn0;
  for(n=1;n<=MAX;n++){
    var c1=0,c2=0,c3=0;
    for(m=0;m<=n;m++){
      var g=WMM_G[n][m]+yf*WMM_DG[n][m],h=WMM_H[n][m]+yf*WMM_DH[n][m];
      var tmp=g*cm[m]+h*sm[m];
      c1+=tmp*P[n][m];c2+=tmp*DP[n][m];c3+=m*(g*sm[m]-h*cm[m])*P[n][m];
    }
    fn*=fn0;BR+=(n+1)*c1*fn;BTH-=c2*fn;BPHI+=c3*fn*invS;
  }
  var psi=th-(Math.PI/2-lat),x=-BTH*Math.cos(psi)-BR*Math.sin(psi),y=BPHI;
  return Math.atan2(y,x)/RAD;
}
var declV=0,declLa=999,declLo=999,declAl=999,declT=0;
// Declinación en grados (positiva al este). Se recalcula al cambiar de zona o
// cada hora: el modelo varía muy despacio y así no se repite en cada fotograma.
function declinacion(){
  if(!pos)return 0;
  var ahora=Date.now(),la=Math.round(pos.latitude*100)/100,lo=Math.round(pos.longitude*100)/100,al=Math.round((pos.altitude||0)/10)*10;
  if(ahora-declT<3600000&&la===declLa&&lo===declLo&&al===declAl)return declV;
  declLa=la;declLo=lo;declAl=al;declT=ahora;
  var d=new Date(),y=d.getUTCFullYear();
  var anio=y+(Date.UTC(y,d.getUTCMonth(),d.getUTCDate())-Date.UTC(y,0,1))/86400000/365.25;
  declV=Math.round(wmmDecl(la,lo,al/1000,anio)*10)/10;
  return declV;
}
// Las calibraciones guardadas por versiones anteriores ya llevaban dentro la
// declinación: se descuenta una vez para no contarla dos veces.
function migrarDecl(){
  try{
    if(localStorage.getItem("decl2025"))return;
    if(!pos)return;
    var d=declinacion();
    if(off||Object.keys(tab).length){
      off=envolver(off-d);
      Object.keys(tab).forEach(function(k){tab[k].o=envolver(tab[k].o-d)});
      guardarOff();
    }
    localStorage.setItem("decl2025","1");
  }catch(e){}
}
function finCal(txt){hzOff=0;hzPrev=null;hzDet=null;calPend=null;guardarOff();reiniciarVivo();$("calst").textContent=txt+(Math.abs(off)>18?" Aviso: corrección grande; si el rumbo no cuadra, quita la calibración y repite apuntando a un pueblo conocido.":"");pintar()}
// Sin datos de orientación (navegador sin brújula) el rumbo es 0 y cualquier corrección sería falsa
function sinBrujula(){return oriN===0}
$("calok").onclick=function(){
  var t=calList[+$("calsel").value];
  if(!t){$("calst").textContent="No hay ningún pueblo cercano en la lista para calibrar.";return}
  if(!pos)return;
  if(sinBrujula()){$("calst").textContent="No llegan datos de la brújula, así que no puedo calibrar en este dispositivo.";return}
  calAnd=null;
  var b=brg(pos.latitude,pos.longitude,t.la,t.lo),o=envolver(b-hd-declinacion());
  if(!$("cal2").checked){
    // Una corrección enorme casi siempre significa que el lugar elegido no es el que se ve
    if(Math.abs(o)>18&&!(calPend&&calPend.i===+$("calsel").value&&dif(calPend.o,o)<5)){
      calPend={i:+$("calsel").value,o:o};
      $("calst").textContent="Esa corrección es muy grande ("+fmtOff(o)+"). Comprueba que «"+t.n+"» es justo el lugar que tienes en la mira. Si estás seguro, vuelve a pulsar «Está en la mira».";
      return;
    }
    calPend=null;off=o;ponerTab(hd,o);cal2={b:null,o:null};finCal("✓ Calibrado ("+fmtOff(o)+")");try{navigator.vibrate(10)}catch(e){};return}
  if(cal2.o===null){
    cal2={b:b,o:o,h:hd};
    $("calst").textContent="Lugar 1 guardado. Elige OTRO lugar en una dirección distinta (al menos 30° de diferencia) y pulsa de nuevo.";
    return;
  }
  if(dif(b,cal2.b)<30){$("calst").textContent="Ese lugar está casi en la misma dirección que el primero. Elige otro más hacia un lado.";return}
  var d2=envolver(o-cal2.o);
  ponerTab(cal2.h,cal2.o);ponerTab(hd,o);
  off=envolver(cal2.o+d2/2);
  var txt="✓ Calibrado con dos lugares ("+fmtOff(off)+")";
  if(Math.abs(d2)>10)txt+=". Aviso: los dos errores difieren "+Math.round(Math.abs(d2))+"°, la brújula no falla igual en todas las direcciones.";
  cal2={b:null,o:null};
  finCal(txt);
  try{navigator.vibrate(10)}catch(e){}
};
// Método andando o en coche: compara la brújula con la dirección real del recorrido (GPS)
$("calgps").onclick=function(){
  if(!pos)return;
  if(sinBrujula()){$("calst").textContent="No llegan datos de la brújula, así que no puedo calibrar en este dispositivo.";return}
  cal2={b:null,o:null};
  calAnd={la:pos.latitude,lo:pos.longitude,s:[]};
  $("calst").textContent="Avanza en línea recta con el móvil en vertical apuntando hacia delante…";
};
function calAndar(c){
  if(!calAnd)return;
  var dm=dst(calAnd.la,calAnd.lo,c.latitude,c.longitude)*1000;
  // Solo cuentan las muestras con el móvil casi vertical (|cabeceo| < 30°), igual que la autocalibración:
  // con el móvil inclinado el rumbo que dan los sensores no es fiable y sesgaría la corrección.
  if(Math.abs(pit)<30)calAnd.s.push(hd);
  var need=Math.max(30,2.5*(c.accuracy||10));
  if(dm<need||calAnd.s.length<2){
    var aviso=Math.abs(pit)>=30?" Pon el móvil en vertical.":"";
    $("calst").textContent="Camina recto… "+Math.round(dm)+" de "+Math.round(need)+" m."+aviso;return}
  var sx=0,sy=0,mal=0;
  calAnd.s.forEach(function(a){sx+=Math.sin(a*R);sy+=Math.cos(a*R)});
  var media=(Math.atan2(sx,sy)/R+360)%360;
  calAnd.s.forEach(function(a){mal=Math.max(mal,dif(a,media))});
  var b=brg(calAnd.la,calAnd.lo,c.latitude,c.longitude);
  calAnd=null;
  if(mal>25){$("calst").textContent="El móvil se movió demasiado (±"+Math.round(mal)+"°). Inténtalo de nuevo apuntando siempre hacia delante.";return}
  off=envolver(b-media-declinacion());ponerTab(media,off);
  finCal("✓ Calibrado andando ("+fmtOff(off)+")");
}
$("calreset").onclick=function(){off=0;tab={};ocho8=false;calAnd=null;cal2={b:null,o:null};finCal("Calibración quitada")};
$("ochocerrar").onclick=function(){calVista(0)};
$("calcerrar").onclick=function(){if(calVivoDelta!==0)guardarOff();calVivoSnap=null;calVivoDelta=0;cerrarOcho();calAnd=null;cal2={b:null,o:null};$("calst").textContent="";document.body.classList.remove("calibrando");$("cal").style.display="none";ajustarMira()};
// ---- Modo coche (se activa solo al detectar velocidad) ----
var hdH=[],gT=0,modoCoche=false,velAlta=0,velBaja=0,posT=0,rumboGPS=null,velGPS=0,autoT=0,wl=null;
function actualizarMarcha(c){
  var v=(typeof c.speed==="number"&&c.speed>=0)?c.speed:0;
  var rh=(typeof c.heading==="number"&&!isNaN(c.heading))?c.heading:null;
  velGPS=v;rumboGPS=(v>1&&rh!==null)?rh:null;
  if(v>=8){velAlta++;velBaja=0}else if(v<2){velBaja++;velAlta=0}
  if(!modoCoche&&velAlta>=3)modoCoche=true;
  if(modoCoche&&velBaja>=20)modoCoche=false;
  // Autocalibración siempre activa: afina la corrección de cada dirección con el rumbo real del GPS.
  // Solo si vas a más de 18 km/h, el móvil está quieto y apunta casi hacia delante (menos de 20° de diferencia).
  hdH.push(hd);if(hdH.length>3)hdH.shift();
  if(rumboGPS!==null&&v>=5&&Math.abs(pit)<30&&hdH.length===3&&maxDif(hdH)<=8){
    var base=offPara(hd),d=envolver(rumboGPS-(hd+base+declinacion()+360)%360);
    if(Math.abs(d)<=20){
      var k=Math.round(hd/45)%8;
      tab[k]={o:envolver(base+0.15*d),n:(tab[k]?tab[k].n:0)+1};
      off=envolver(off+0.05*d);autoT=Date.now();hzOff*=0.8;
      if(Date.now()-gT>10000){gT=Date.now();guardarOff()}
    }
  }
}
// El interruptor «ajustes automáticos» ya no existe: afinar sola al moverse es
// siempre parte del funcionamiento. Se guarda la corrección de la brújula cada 10 s.
// Entre dos lecturas del GPS, calcula dónde estás según velocidad y rumbo
function posEfectiva(){
  if(!pos)return null;
  var dt=(Date.now()-posT)/1000;
  if(modoCoche&&rumboGPS!==null&&velGPS>=3&&dt>0&&dt<4){
    var dm=velGPS*dt;
    return{latitude:pos.latitude+dm*Math.cos(rumboGPS*R)/111320,longitude:pos.longitude+dm*Math.sin(rumboGPS*R)/(111320*Math.cos(pos.latitude*R)),altitude:pos.altitude,accuracy:pos.accuracy};
  }
  return pos;
}
// Mantiene la pantalla encendida mientras se usa
async function pantallaEncendida(on){
  try{
    if(on){if(navigator.wakeLock&&!wl){wl=await navigator.wakeLock.request("screen");wl.addEventListener("release",function(){wl=null})}}
    else if(wl){await wl.release();wl=null}
  }catch(e){}
}
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&document.body.classList.contains("on")){pantallaEncendida(true);var tr=stream&&stream.getVideoTracks()[0];
  if(tr&&tr.readyState==="ended"){stream=null;pista=null}
  if(!stream)camara(true)}});
// ---- Zoom de la cámara (con dos dedos o con los botones) ----
var zoom=1,zMax=6,pista=null,capZoom=null,pz=null,pzFin=0,modosFoco=[],capDist=null,tFoco=null,tZ=null,ultRef=0;
function fmtZoom(z){return "Zoom ×"+String(parseFloat(z.toFixed(1))).replace(".",",")}
function aplicarZoom(z){
  zoom=Math.max(1,Math.min(zMax,z));
  stabEsc=stabEscala();
  if(capZoom&&pista){
    // El zoom lo hace la cámara; el CSS solo pone el sobreencuadre del estabilizador
    try{pista.applyConstraints({advanced:[{zoom:zoom}]}).catch(function(){capZoom=null;aplicarZoom(zoom)})}catch(e){capZoom=null;aplicarZoom(zoom)}
  }
  aplicarTransformCam();
  $("zval").textContent=fmtZoom(zoom);
  // Tras cambiar el zoom, vuelve a enfocar (si la cámara lo permite)
  clearTimeout(tZ);tZ=setTimeout(function(){if(pista&&modosFoco.length)enfocar()},600);
}
$("zmas").onclick=function(){aplicarZoom(zoom*1.25)};
$("zmenos").onclick=function(){aplicarZoom(zoom/1.25)};
function dist2(t){var dx=t[0].clientX-t[1].clientX,dy=t[0].clientY-t[1].clientY;return Math.sqrt(dx*dx+dy*dy)}
document.addEventListener("touchstart",function(e){if(document.body.classList.contains("on")&&e.touches.length===2)pz={d:dist2(e.touches),z:zoom}},{passive:true});
document.addEventListener("touchmove",function(e){if(pz&&e.touches.length===2){e.preventDefault();aplicarZoom(pz.z*dist2(e.touches)/pz.d)}},{passive:false});
document.addEventListener("touchend",function(e){if(e.touches.length<2){if(pz)pzFin=Date.now();pz=null}});
// ---- Estabilizador de cámara ----
// Las etiquetas se dibujan con el rumbo y el cabeceo filtrados, pero la imagen del
// sensor va al ritmo del móvil: a zoom alto tiembla debajo de ellas. Aquí se mueve
// #cam justo lo que se separa del filtro, en horizontal y en vertical, para que el
// paisaje caiga donde marcan las etiquetas. El sobreencuadre (scale) crece con el
// zoom: es lo que da margen para moverse sin que aparezcan bordes negros.
var stab=true,stabX=0,stabY=0,stabEsc=1,rafS=0;
function stabEscala(){return 1+Math.min(0.05+0.025*(zoom-1),0.18)}
function aplicarTransformCam(){
  var v=$("cam");if(!v)return;
  var s=(capZoom?1:zoom)*(stab?stabEsc:1);
  var tx=stab?stabX:0,ty=stab?stabY:0;
  var t=(Math.abs(tx)<0.1&&Math.abs(ty)<0.1&&Math.abs(s-1)<1e-4)?"":"translate("+tx.toFixed(1)+"px,"+ty.toFixed(1)+"px) scale("+s.toFixed(4)+")";
  if(v._tr!==t){v.style.transform=t;v._tr=t}
  // #etq y #sil ya se dibujan usando el rumbo y cabeceo filtrados (hd, pitF);
  // mover #cam en sentido inverso estabiliza el vídeo sobre ese mismo marco de la mira.
  var e=$("etq");if(e&&e._tr){e.style.transform="";e._tr=""}
}
function estabilizar(){
  if(rafS)return;
  rafS=requestAnimationFrame(function(){rafS=0;estabilizarYa()});
}
function estabilizarYa(){
  if(!stab||!document.body.classList.contains("on")){stabX=0;stabY=0;aplicarTransformCam();return}
  var f=fEff();
  var dH=hdRaw===null?0:envolver(hdRaw-hd);
  if(Math.abs(dH)>8)dH=0; // salto de la brújula, no del móvil
  var dP=pitF-pit;
  if(Math.abs(dP)>8)dP=0;
  var mx=innerWidth*(stabEsc-1)*0.42,my=innerHeight*(stabEsc-1)*0.42;
  stabX=Math.max(-mx,Math.min(mx,f*R*dH));
  stabY=Math.max(-my,Math.min(my,f*R*dP));
  aplicarTransformCam();
}
// ---- Enfoque de la cámara ----
function aplicarFoco(c){return pista?pista.applyConstraints({advanced:[c]}):Promise.reject(new Error("sin cámara"))}
function nada(){}
function iniciarFoco(){
  var w=$("fdw");w.className="";
  if(modosFoco.indexOf("continuous")>=0)aplicarFoco({focusMode:"continuous"}).catch(nada);
  if(capDist&&modosFoco.indexOf("manual")>=0){
    var mn=capDist.min>0?capDist.min:0.05,mx=isFinite(capDist.max)&&capDist.max>mn?capDist.max:100,f=$("fdist");
    f.value=1;
    f.oninput=function(){var d=mn*Math.pow(mx/mn,parseFloat(f.value));aplicarFoco({focusMode:"manual",focusDistance:d}).catch(nada)};
    $("fauto").onclick=function(){f.value=1;aplicarFoco({focusMode:modosFoco.indexOf("continuous")>=0?"continuous":"single-shot"}).catch(nada)};
    w.className="v";
  }
}
var focoTemp=null;
function ocultarFoco(){clearTimeout(focoTemp);$("foco").className=""}
function anilloFoco(x,y){
  var e=$("foco");clearTimeout(focoTemp);e.style.left=x+"px";e.style.top=y+"px";e.className="";void e.offsetWidth;e.className="v";
  // La animación es decorativa: el foco nunca debe depender de ella para desaparecer.
  focoTemp=setTimeout(ocultarFoco,1200);
}
$("foco").addEventListener("animationend",ocultarFoco);
async function reiniciarCamara(){
  // iPhone/Safari no deja controlar el foco: volver a abrir la cámara hace que enfoque de nuevo
  if(!stream||camBusy)return;
  stream.getTracks().forEach(function(t){t.stop()});stream=null;pista=null;
  await camara(true);
}
function enfocar(x,y){
  if(!pista&&!stream)return;
  if(x!=null)anilloFoco(x,y);
  if(modosFoco.length){
    var cont=modosFoco.indexOf("continuous")>=0,c={focusMode:modosFoco.indexOf("single-shot")>=0?"single-shot":(cont?"continuous":modosFoco[0])};
    if(x!=null){
      var v=$("cam"),W=innerWidth,H=innerHeight,vw=v.videoWidth,vh=v.videoHeight;
      if(vw){
        // Compensar estabilizador: stabX, stabY, stabEsc
        var s=Math.max(W/vw,H/vh);
        var tx=stab?stabX:0, ty=stab?stabY:0, te=stab?stabEsc:1;
        var ax=Math.min(1,Math.max(0,((x-tx-W/2)/te/s+vw/2)/vw));
        var ay=Math.min(1,Math.max(0,((y-ty-H/2)/te/s+vh/2)/vh));
        c.pointsOfInterest=[{x:ax,y:ay}]
      }
    }
    var c2={focusMode:c.focusMode};
    aplicarFoco(c).catch(function(){return aplicarFoco(c2)}).catch(nada);
    clearTimeout(tFoco);
    if(cont)tFoco=setTimeout(function(){aplicarFoco({focusMode:"continuous"}).catch(nada)},1800);
  }else if(x!=null&&Date.now()-ultRef>3000){
    ultRef=Date.now();reiniciarCamara();
  }
}
$("cam").addEventListener("click",function(e){if(Date.now()-pzFin<500)return;enfocar(e.clientX,e.clientY);identificarToque(e.clientX,e.clientY)});
// ---- Pulsar sobre la imagen para saber qué pueblo hay en ese punto ----
var tapSel=null,tapPico=null,etqHit=[],tTap=null;
function distTxt(k){return (k<10?k.toFixed(1):Math.round(k)).toString().replace(".",",")+" km"}
function mostrarToque(x,html){
  var b=$("toque"),W=innerWidth,H=innerHeight;
  b.innerHTML=html;b.style.display="block";
  var cal=b.querySelector("#toqueCal");
  if(cal)cal.onclick=function(ev){ev.preventDefault();finToque();abrirCalibracion()};
  var w=b.offsetWidth,h=b.offsetHeight;
  var l=Math.max(8,Math.min(W-w-8,x-w/2)),t=toqueY-h-50;
  if(t<8)t=toqueY+50;
  b.style.transform="translate("+Math.round(l)+"px,"+Math.round(t)+"px)";
}
var toqueY=0;
function identificarToque(x,y){
  clearTimeout(tTap);tapPico=null;toqueY=y;
  // La precisión del sensor no sustituye ni invalida una calibración ya guardada.
  // Usa el mismo umbral que el indicador: una corrección manual o el 8 permiten identificar.
  if(!brujulaCalibrada()&&typeof prec==="number"&&isFinite(prec)&&(prec<0||prec>20)){
    tapSel=null;mostrarToque(x,'<div class="toque-nombre"><span style="color:#fbbf24">🧭</span> Brújula sin calibrar</div><div class="toque-detalle">Precisión '+Math.round(prec)+'°. <a id="toqueCal" href="#cal">Calibra la brújula</a> para identificar.</div>');tTap=setTimeout(finToque,8000);return}
  if(!DEMLOC){
    tapSel=null;mostrarToque(x,'<div class="toque-nombre"><span style="color:#fbbf24">⏳</span> Cargando relieve…</div><div class="toque-detalle">Espera a que termine para identificar con precisión.</div>');tTap=setTimeout(finToque,5000);return}
  if(pos&&typeof pos.accuracy==="number"&&pos.accuracy>30){
    tapSel=null;mostrarToque(x,'<div class="toque-nombre"><span style="color:#fbbf24">📍</span> GPS poco preciso</div><div class="toque-detalle">±'+Math.round(pos.accuracy)+' m. Espera señal mejor o elige pueblo en Buscar.</div>');tTap=setTimeout(finToque,6000);return}
  var W=innerWidth,H=innerHeight,f=fEff(),best=null,i,p;
  if(pit<-40||pit>(verPicos?55:30)){tapSel=null;mostrarToque(x,'<div class="toque-nombre">'+(verPicos?"Baja un poco el móvil":"Apunta hacia el horizonte")+'</div>');tTap=setTimeout(finToque,3000);return}
  // 1) Lo que ya está dibujado: punto o etiqueta bajo el dedo (el más cercano al toque)
  var bd=1e9;
  for(i=0;i<etqHit.length;i++){
    p=etqHit[i];
    var dP=Math.hypot(x-p.x,y-p.y),enEt=Math.abs(x-p.x)<=p.w/2+4&&y>=p.ty-34&&y<=p.ty+4;
    var dd=enEt?Math.min(dP,Math.abs(x-p.x)):dP;
    if((enEt||dP<=44)&&dd<bd){bd=dd;best=p}
  }
  // 2) Si no, por dirección: pueblos en la vertical del toque, cuyo relieve deje verlos
  if(!best&&verPicos){
    var pe2=posEfectiva(),hd2=rumboC(),bs2=1e9;
    for(i=0;i<PK.length;i++){
      var k=PK[i];
      if(Math.abs(k.la-pe2.latitude)>alcance/110||Math.abs(k.lo-pe2.longitude)>alcance/(110*Math.max(0.01,Math.cos(pe2.latitude*R))))continue;
      var a2=envolver(brg(pe2.latitude,pe2.longitude,k.la,k.lo)-hd2);
      if(Math.abs(a2)>60)continue;
      var dx2=Math.abs(W/2+f*Math.tan(a2*R)-x);if(dx2>45)continue;
      var dk2=dst(pe2.latitude,pe2.longitude,k.la,k.lo);
      if(dk2<0.5||dk2>alcance)continue;
      var v2=panVis(k);if(v2===null||v2===undefined)v2=(pan?true:dk2<=10);
      if(v2!==true)continue;
      var sc2=dx2-k.e/200;
      if(sc2<bs2){bs2=sc2;best={n:k.n,la:k.la,lo:k.lo,e:k.e,dk:dk2,pico:true}}
    }
  }
  if(!best&&!verPicos){
    var pe=posEfectiva(),hdc=rumboC();
    var dmax=alcance,dLa=dmax/111,dLo=dmax/(111*Math.max(0.2,Math.cos(pe.latitude*R)));
    var c=enRecuadro(pe.latitude,pe.longitude,dLa,dLo),bs=1e9;
    for(i=0;i<c.length;i++){
      var q=c[i],t=q[3]||"city",corto=(t==="hamlet"||t==="isolated_dwelling");
      if(corto&&!verAldeas)continue;
      if(verPicos)continue;
      var dk=dst(pe.latitude,pe.longitude,q[1],q[2]);
      if(dk<0.5||dk>alcance||(corto&&dk>12))continue;
      var px=W/2+f*Math.tan(envolver(brg(pe.latitude,pe.longitude,q[1],q[2])-hdc)*R);
      if(Math.abs(envolver(brg(pe.latitude,pe.longitude,q[1],q[2])-hdc))>60)continue;
      var ddx=Math.abs(px-x);
      if(ddx>45)continue;
      var cand={n:q[0],la:q[1],lo:q[2],t:t,dk:dk},v=estadoVis(cand);
      if(v===undefined||v===null)v=dk<=10;
      if(v!==true)continue;
      var sc=ddx+dk*0.15; // a igualdad de dirección, gana el más cercano
      if(sc<bs){bs=sc;best=cand}
    }
  }
  if(!best){tapSel=null;mostrarToque(x,'<div class="toque-nombre">'+(verPicos?"Aquí no veo ningún pico":"Aquí no veo ningún pueblo")+'</div><div class="toque-detalle">Prueba a pulsar más cerca de un punto de color</div>');tTap=setTimeout(finToque,3500);pintar();return}
  if(best.pico){
    tapSel=null;
    tapPico=puntoCompleto(best);
    resultadoOculto=false;document.body.classList.remove("resultado-cerrado");
    // Si la etiqueta del pico ya está dibujada, se resalta en vez de abrir un
    // bocadillo que la duplique y tape las etiquetas de al lado.
    var ya=null;
    for(i=0;i<etqHit.length;i++){
      var ph=etqHit[i];
      if(ph.pico&&ph.n===best.n&&Math.abs(ph.la-best.la)<1e-6&&Math.abs(ph.lo-best.lo)<1e-6){ya=ph;break}
    }
    if(ya){
      historialAgregar({n:best.n,la:best.la,lo:best.lo,t:"peak",pk:true,e:best.e});
      $("toque").style.display="none";
      tTap=setTimeout(finToque,6000);pintar();return;
    }
    mostrarToque(x,'<div class="toque-nombre"><span style="color:'+COLPK+'">▲</span> '+esc(best.n)+'</div><div class="toque-detalle">'+Math.round(best.e).toLocaleString("es-ES")+' m · a '+distTxt(best.dk)+'</div>');
    historialAgregar({n:best.n,la:best.la,lo:best.lo,t:"peak",pk:true,e:best.e});
    tTap=setTimeout(finToque,6000);pintar();return;
  }
  tapSel=puntoCompleto(best);
  resultadoOculto=false;document.body.classList.remove("resultado-cerrado");
  mostrarToque(x,'<div class="toque-nombre"><span style="color:'+colorDe(best)+'">●</span> '+esc(best.n)+'</div><div class="toque-detalle">a '+distTxt(best.dk)+'</div>');
  historialAgregar({n:best.n,la:best.la,lo:best.lo,t:best.t||"hamlet"});
  tTap=setTimeout(finToque,6000);
  pintar();
}
function finToque(){clearTimeout(tTap);tapSel=null;tapPico=null;ocultarFoco();var b=$("toque");b.style.display="none";b.innerHTML="";pintar()}

var tToast=null,tCons=null;
function avisar(txt,ms){var t=$("toast");t.textContent=txt;t.className="";void t.offsetWidth;t.className="v";clearTimeout(tToast);tToast=setTimeout(function(){t.className=""},ms||6200)}
// Consejos de primera vez: cada uno sale una sola vez y no vuelve (se recuerdan en localStorage)
function mostrarGuia(conPermisos){
  $("guiaPerm").style.display=conPermisos?"block":"none";
  $("guia").style.display="flex";$("guia").scrollTop=0;$("guiaok").focus();
}
$("guiaok").onclick=function(){$("guia").style.display="none"};
function consejosPrimeraVez(){
  var visto=true;try{visto=localStorage.getItem("guiaVista")==="1"}catch(e){}
  if(visto)return;
  clearTimeout(tCons);
  tCons=setTimeout(function(){
    if($("permisos").style.display==="flex")return; // no pisa el aviso de permisos en la misma primera visita
    try{localStorage.setItem("guiaVista","1")}catch(e){}
    mostrarGuia(false);
  },1500);
}
// ---- Guía completa interactiva y descarga del PDF ----
var ayudaCargada=false,ayudaFoco=null;
function abrirAyuda(){
  var a=$("ayuda");
  if(!a)return;
  if(!ayudaCargada){$("ayudaMarco").src="docs/guia.html?embed=1";ayudaCargada=true}
  ayudaFoco=document.activeElement;
  a.classList.add("abierta");
  document.body.classList.add("ayuda-abierta");
  setTimeout(function(){try{$("ayudaCerrar").focus()}catch(e){}},60);
}
function cerrarAyuda(){
  var a=$("ayuda");
  if(!a||!a.classList.contains("abierta"))return;
  a.classList.remove("abierta");
  document.body.classList.remove("ayuda-abierta");
  try{if(ayudaFoco&&ayudaFoco.focus)ayudaFoco.focus()}catch(e){}
}
$("vconsejos").onclick=abrirAyuda;
$("ayudaCerrar").onclick=cerrarAyuda;
function abrirMas(){
  var s=$("masSheet"),b=$("masBackdrop"),btn=$("masBtn");
  if(!s||!b)return;
  s.hidden=false;b.hidden=false;
  if(btn)btn.setAttribute("aria-expanded","true");
}
function cerrarMas(){
  var s=$("masSheet"),b=$("masBackdrop"),btn=$("masBtn");
  if(s)s.hidden=true;
  if(b)b.hidden=true;
  if(btn)btn.setAttribute("aria-expanded","false");
}
if($("masBtn"))$("masBtn").onclick=function(){if($("masSheet").hidden)abrirMas();else cerrarMas()};
if($("masCerrar"))$("masCerrar").onclick=cerrarMas;
if($("masBackdrop"))$("masBackdrop").onclick=cerrarMas;
if($("masAnadir"))$("masAnadir").onclick=function(){cerrarMas();abrirAnadir()};
if($("masGuia"))$("masGuia").onclick=function(){cerrarMas();abrirAyuda()};
window.addEventListener("message",function(e){if(e.origin===location.origin&&e.source===$("ayudaMarco").contentWindow&&e.data&&e.data.tipo==="cerrar-ayuda")cerrarAyuda()});

["gesturestart","gesturechange","gestureend"].forEach(function(n){document.addEventListener(n,function(e){if(document.body.classList.contains("on"))e.preventDefault()},{passive:false})});
// ---- Panorama del terreno: relieve en abanico de ±45° y hasta 80 km ----
var pan=null,panEnCurso=false,panBloq=0,elevC={},colaE={},pidiendoE=false,FOVL=69.4,FOVDEF=69.4;
// El campo de visión real cambia con el móvil y con el recorte del vídeo: se puede
// ajustar en «Calibrar → Campo de visión» y se guarda en el móvil.
try{var fovG=parseFloat(localStorage.getItem("fov"));if(fovG>=45&&fovG<=95)FOVL=fovG}catch(e){}
// DEM GLO-30: resolución 30 m (1 arc-segundo) bajo demanda por tiles
// Cada tile cubre 0.01° x 0.01° (~1.1 km x 1.1 km) y se guarda en IndexedDB
var dem30Cache={},dem30Pend={},dem30Cola=Promise.resolve(),DEM30_MAX=2000;
var dem30Idx=null;
async function dem30IdxCargar(){if(!dem30Idx){try{dem30Idx=(await bdGet("dem30Idx"))||{}}catch(e){dem30Idx={}}}return dem30Idx}
// Calibración automática de horizonte: cuando el móvil está nivelado (pit ~ 0°) y hay relieve
var hzAutoCal=true,hzAutoCalPend=false,hzAutoCalT=0;
// FOV real por dispositivo: detectado desde la cámara o guardado
var fovRealDetected=false;
function fmtFov(v){return v.toFixed(1).replace(".",",")+"°"}
function fijarFov(v){
  if(!isFinite(v))return;
  FOVL=Math.max(45,Math.min(95,v));
  try{localStorage.setItem("fov",String(FOVL))}catch(e){}
  if($("fovv"))$("fovv").textContent=fmtFov(FOVL);
  if($("fovr"))$("fovr").value=String(Math.round(FOVL*10)/10);
  pintar();
}
// Detecta el FOV real de la cámara usando las dimensiones del sensor o el stream
async function detectarFovReal(){
  if(fovRealDetected)return;
  var v=$("cam");
  if(!v||!v.srcObject)return;
  try{
    var track=v.srcObject.getVideoTracks()[0];
    if(track&&track.getCapabilities){
      var caps=track.getCapabilities();
      // Algunos dispositivos reportan el FOV en getCapabilities
      if(caps.facingMode==="environment"&&typeof caps.width==="number"&&typeof caps.height==="number"){
        var vw=track.getSettings().width||v.videoWidth;
        var vh=track.getSettings().height||v.videoHeight;
        if(vw&&vh){
          // Estimar FOV a partir del aspect ratio típico de móviles
          // FOV horizontal típico: 60-75°
          var aspect=vw/vh;
          var fovEst=aspect>1.7?72:aspect>1.5?68:64;
          if(Math.abs(FOVL-fovEst)>2){
            FOVL=fovEst;
            try{localStorage.setItem("fov",String(FOVL))}catch(e){}
            fovRealDetected=true;
            if($("fovv"))$("fovv").textContent=fmtFov(FOVL);
            if($("fovr"))$("fovr").value=String(Math.round(FOVL*10)/10);
            avisar("FOV detectado automáticamente: "+fmtFov(FOVL),3000);
            pintar();
          }
        }
      }
    }
  }catch(e){}
}
// DEM GLO-30: obtiene elevación a 30 m de resolución desde tiles locales o red
async function dem30Get(la,lo){
  var q=0.01; // 0.01° ~ 1.1 km por tile
  var cel=Math.round(la/q)+","+Math.round(lo/q);
  if(dem30Cache[cel]!==undefined)return dem30Cache[cel];
  var d=null;
  try{var v=await bdGet("dem30:"+cel);if(v&&v.d)d=v.d}catch(e){}
  if(d){
    dem30Cache[cel]=d;
    // LRU simple
    var ks=Object.keys(dem30Cache);
    if(ks.length>50)delete dem30Cache[ks[0]];
    return d;
  }
  // Si no está en caché, pedir a la red (Open-Meteo DEM o similar)
  return null;
}
async function dem30Guardar(cel,obj){
  var ya=dem30Pend[cel]!==undefined;dem30Pend[cel]=obj;
  if(ya)return dem30Cola;
  dem30Cola=dem30Cola.then(function(){var o=dem30Pend[cel];delete dem30Pend[cel];return dem30GuardarReal(cel,o)});
  return dem30Cola;
}
async function dem30GuardarReal(cel,obj){
  try{
    var idx=await dem30IdxCargar(),t=Date.now();
    await bdSet("dem30:"+cel,{t:t,d:obj});
    idx[cel]=t;
    var ks=Object.keys(idx);
    if(ks.length>DEM30_MAX){
      var viejas=ks.sort(function(a,b){return idx[a]-idx[b]}).slice(0,ks.length-DEM30_MAX+200);
      viejas.forEach(function(k){delete idx[k];delete dem30Cache[k]});
      await bdDel(viejas.map(function(k){return "dem30:"+k}));
    }
    await bdSet("dem30Idx",idx);
  }catch(e){}
}
// Calibración automática de horizonte cuando el móvil está nivelado
function horizonteAutoCal(){
  if(!hzAutoCal||!pos||!pan||panEnCurso||modoCoche||document.hidden||!document.body.classList.contains("on"))return;
  if($("cal").style.display==="block"||zoom>1.05||Math.abs(pit)>5)return; // móvil debe estar casi nivelado
  var hc=rumboC();if(Math.abs(envolver(hc-pan.c))>20)return;
  if(Date.now()-hzAutoCalT<10000)return; // no más de una cada 10 s
  hzAutoCalPend=true;
  hzAutoCalT=Date.now();
  // Programar captura en el siguiente frame de animación
  requestAnimationFrame(function(){
    if(!hzAutoCalPend)return;
    var im=capturarGris(96);
    if(!im)return;
    var sk=skyline(im.g,im.w,im.h);
    if(sk.fuerza<10)return;
    var v=$("cam"),r=ajusteHorizonte(sk.y,im.w,im.h,v.videoWidth,v.videoHeight,pitF*R,hc);
    if(!r||r.conf<0.7||Math.abs(r.s)>=10)return;
    // Aplicar corrección automática suave
    var base=offPara(hd),peso=0.4,obj=envolver(base+r.s);
    off=envolver(base+peso*envolver(obj-base));
    try{localStorage.setItem("off",JSON.stringify(off))}catch(e){}
    hzAutoCalPend=false;
    avisar("Horizonte auto-calibrado: "+fmtOff(r.s),2500);
    pintar();
  });
}
var selVis=null,selVisT=0;
var DS=[0.3,0.6,1,1.5,2,2.5,3,4,5,6,7,8,9,10,12,14,16,18,20,23,26,29,32,35,40,48,56,64,72,80];
// Alcance normal 40 km; el interruptor 🔭 lo amplía a 80 km (pide solo los puntos lejanos que falten)
var alcance=40;
var usarRelieve=true;
function nJ(a){var n=0;while(n<DS.length&&DS[n]<=a+0.001)n++;return n}
function ek(p){return p.la.toFixed(4)+","+p.lo.toFixed(4)}
function panIdx(az){return (envolver(az-pan.c)+45)/(2.5*(pan.paso||1))}
function Smod(az){var f=panIdx(az);if(f<0||f>pan.az.length-1)return null;var i=Math.floor(f),j=Math.min(i+1,pan.az.length-1),t=f-i;return pan.S[i]*(1-t)+pan.S[j]*t}
// El relieve se guarda en el móvil por celdas de ~500 m y rayos fijos cada 2,5°: al repetir un sitio no se pide nada
var demC={},panProg="",panoTim=0;
// Reintenta el panorama aunque el móvil esté quieto (si no, solo se reintentaría al mover la brújula)
function reintentarPano(ms){
  ms=Math.max(ms,bloqRel-Date.now()+1000);
  panBloq=Date.now()+ms;
  clearTimeout(panoTim);
  panoTim=setTimeout(function(){panBloq=0;pintar()},ms+250);
}
// Relieve guardado en IndexedDB (mucho más espacio que localStorage). Cada celda lleva la fecha de último uso
// y, al pasar de DEM_MAX celdas, se borran solo las más antiguas en vez de todo.
var DEM_MAX=1500,demIdx=null;
async function cargarDemIdx(){if(!demIdx){try{demIdx=(await bdGet("demIdx3"))||{}}catch(e){demIdx={}}}return demIdx}
async function demGet(c){
  if(demC[c])return demC[c];
  var d=null;
  try{var v=await bdGet("dem3:"+c);if(v&&v.d)d=v.d}catch(e){}
  var ks=Object.keys(demC);if(ks.length>40)ks.forEach(function(k){delete demC[k]});
  demC[c]=d||{};
  return demC[c];
}
var demCola=Promise.resolve(),demPend={};
// Las escrituras van en cola (una a la vez) y las pendientes de una misma celda se fusionan en una sola
function demGuardar(c,obj){
  var ya=demPend[c]!==undefined;demPend[c]=obj;
  if(ya)return demCola;
  demCola=demCola.then(function(){var o=demPend[c];delete demPend[c];return demGuardarReal(c,o)});
  return demCola;
}
async function demGuardarReal(c,obj){
  try{
    var idx=await cargarDemIdx(),t=Date.now();
    await bdSet("dem3:"+c,{t:t,d:obj});
    idx[c]=t;
    var ks=Object.keys(idx);
    if(ks.length>DEM_MAX){
      var viejas=ks.sort(function(a,b){return idx[a]-idx[b]}).slice(0,ks.length-DEM_MAX+100);
      viejas.forEach(function(k){delete idx[k];delete demC[k]});
      await bdDel(viejas.map(function(k){return "dem3:"+k}));
    }
    await bdSet("demIdx3",idx);
  }catch(e){}
}
// Pasa a IndexedDB el relieve que versiones anteriores dejaron en localStorage (y libera ese espacio)
// Limpia el relieve de versiones anteriores: usaba otra lista de distancias y ya no sirve
(async function limpiarDemAntiguo(){
  try{Object.keys(localStorage).filter(function(k){return k.indexOf("dem:")===0}).forEach(function(k){localStorage.removeItem(k)})}catch(e){}
  try{
    var d=await idb();
    await new Promise(function(res){
      var t=d.transaction("kv","readwrite"),st=t.objectStore("kv"),c=st.openKeyCursor(IDBKeyRange.bound("dem","dem:\uffff"));
      c.onsuccess=function(){var cur=c.result,k=cur&&String(cur.key);if(cur){if(/^dem:|^dem2:|^demIdx2?$/.test(k))st.delete(cur.key);cur.continue()}};
      t.oncomplete=res;t.onerror=res;t.onabort=res;
    });
  }catch(e){}
})();
var relieveIntentado=false;
async function construirPano(){
  if(!usarRelieve||panEnCurso||Date.now()<panBloq||!pos)return;
  panEnCurso=true;
  if(!DEMLOC&&!relieveIntentado){
    relieveIntentado=true;
    await cargarRelieve();
    if(!pos||!usarRelieve){panEnCurso=false;return}
    if(DEMLOC)return; // relieveListo arranca el cálculo con el nuevo archivo
  }panProg="0%";
  var gen=++panGen;
  var q=0.005,la=Math.round(pos.latitude/q)*q,lo=Math.round(pos.longitude/q)*q,cel=Math.round(pos.latitude/q)+","+Math.round(pos.longitude/q);
  var k0=Math.round(rumboC()/2.5)-18,ks=[],dem=await demGet(cel),falta=[],i,j;
  var nj=nJ(alcance),libre=DEMLOC?1e9:Math.max(0,omLibres()-RESERVA_ELEV);
  function rayos(paso){var a=[];for(var n=0;n<37;n+=paso)a.push(((k0+n)%144+144)%144);return a}
  function faltan(paso){
    var a=[];if(dem.o===undefined)a.push("o");
    rayos(paso).forEach(function(k){for(var n=0;n<nj;n++)if(dem[k+"|"+n]===undefined)a.push(k+"|"+n)});
    return a;
  }
  // Panorama progresivo: primero la resolucion mas fina que quepa en el cupo.
  // Si no cabe ninguna, se usa la mas gruesa (5-7,5 grados) y se afina en la siguiente pasada.
  var pasoPan=0;
  for(var pp=1;pp<=3;pp++){
    var fpp=faltan(pp);
    if(fpp.length<=libre){pasoPan=pp;falta=fpp;ks=rayos(pp);break}
  }
  if(!pasoPan){
    if(gen===panGen){
      panEnCurso=false;panProg="";
      reintentarPano(20000);
      $("msg").textContent="Cuota de relieve agotada; lo reintentaré automáticamente.";
    }
    return;
  }
  function pt(id){var s=id.split("|"),az=s[0]*2.5,d=DS[+s[1]];return[la+d*Math.cos(az*R)/111.32,lo+d*Math.sin(az*R)/(111.32*Math.cos(la*R))]}
  var total=falta.length,hecho=0,nLote=0,ok=true,fuente="",alcA=alcance;
  while(falta.length&&ok&&pos){
    var lote=falta.splice(0,100),lats=[],lons=[];
    lote.forEach(function(id){var p=id==="o"?[la,lo]:pt(id);lats.push(p[0].toFixed(5));lons.push(p[1].toFixed(5))});
    var al=await altitudes(lats,lons);
    if(!al){ok=false;break}
    fuente=al.f;lote.forEach(function(id,n){dem[id]=al.h[n]});
    hecho+=lote.length;panProg=Math.round(100*hecho/total)+"%";if(++nLote%5===0&&al.f!=="relieve incluido")demGuardar(cel,dem);
    pintar();
  }
  if(hecho>0&&fuente!=="relieve incluido")demGuardar(cel,dem); // guarda también lo descargado si el proceso se corta
  if(gen!==panGen)return; // llegó el archivo (u otro panorama): este cálculo ya no vale
  panEnCurso=false;
  if(!ok||!pos){reintentarPano(30000);return}
  var gps=pos.altitude,H0=(typeof gps==="number"&&gps>dem.o+150)?gps:dem.o+2,azs=[],M=[],S=[];
  ks.forEach(function(k){
    azs.push(k*2.5);var m=-9,fila=[];
    for(j=0;j<nj;j++){var dm=DS[j]*1000,ang=Math.atan2(dem[k+"|"+j]-H0-dm*dm*CURVATURA,dm);if(ang>m)m=ang;fila.push(m)}
    M.push(fila);S.push(m);
  });
  pan={la:la,lo:lo,c:azs[Math.floor(azs.length/2)],az:azs,M:M,S:S,H0:H0,cel:cel,alc:alcA,paso:pasoPan,t:Date.now()};
  fuenteRel=(fuente||"memoria del móvil")+", panorama";errRel="";
  pintar();
}
// true/false si el pueblo se ve; undefined si falta algún dato; null si hay que usar el método anterior
function panVis(p){
  if(!usarRelieve)return true;
  if(Date.now()<panBloq)return null;
  if(!pan)return undefined;
  var az=brg(pan.la,pan.lo,p.la,p.lo),dk=dst(pan.la,pan.lo,p.la,p.lo),f=panIdx(az);
  if(dk>pan.alc||dk<0.4||f<0||f>pan.az.length-1)return null;
  var e=(typeof p.e==="number")?p.e:elevC[ek(p)];
  if(e===undefined){pedirElev(p);return undefined}
  if(e===null)return null;
  var i=Math.floor(f),j2=Math.min(i+1,pan.az.length-1),t=f-i,j=-1,k;
  for(k=0;k<DS.length&&DS[k]<dk-0.05;k++)j=k;
  if(j<0)return true;
  var occ=pan.M[i][j]*(1-t)+pan.M[j2][j]*t,dm=dk*1000;
  return Math.atan2(e+10-pan.H0-dm*dm*CURVATURA,dm)>=occ-0.004;
}
// Las altitudes de los pueblos no cambian: se guardan en IndexedDB y se reutilizan entre sesiones (tope 30000)
var elevS={},elevTim=0;
(async function elevCargar(){
  try{await limpiarDatosViejos();var o=await bdGet("elevP");if(o&&o.d){for(var k in o.d){if(elevC[k]===undefined)elevC[k]=o.d[k];elevS[k]=o.d[k]}}}catch(e){}
})();
function elevGuardar(){
  clearTimeout(elevTim);
  elevTim=setTimeout(async function(){
    try{
      var ks=Object.keys(elevS);
      if(ks.length>30000){ks.slice(0,ks.length-25000).forEach(function(k){delete elevS[k]})}
      await bdSet("elevP",{d:elevS});
    }catch(e){}
  },4000);
}
function pedirElev(p){colaE[ek(p)]=[p.la,p.lo];if(!pidiendoE){pidiendoE=true;setTimeout(vaciarElev,200)}}
// Las altitudes de las etiquetas se piden por tandas y solo con el cupo que sobra en este minuto:
// si no hay cupo, se quedan en cola y se piden en cuanto Open-Meteo reinicie la cuenta.
async function vaciarElev(){
  var libres=omLibres();
  if(libres<1||Date.now()<bloqRel){
    pidiendoE=false;
    if(Object.keys(colaE).length)setTimeout(function(){if(!pidiendoE){pidiendoE=true;vaciarElev()}},4000);
    return;
  }
  var ks=Object.keys(colaE).slice(0,Math.min(100,libres)),lats=[],lons=[];
  ks.forEach(function(k){lats.push(colaE[k][0].toFixed(5));lons.push(colaE[k][1].toFixed(5))});
  if(ks.length){
    var al=await altitudes(lats,lons);
    ks.forEach(function(k,i){delete colaE[k];if(al){if(elevC[k]===undefined)elevC[k]=al.h[i];if(typeof al.h[i]==="number"&&al.f!=="relieve incluido")elevS[k]=al.h[i]}else{elevC[k]=null;setTimeout(function(){delete elevC[k]},30000)}});
    if(al&&al.f!=="relieve incluido")elevGuardar();
  }
  pidiendoE=false;
  if(Object.keys(colaE).length){pidiendoE=true;setTimeout(vaciarElev,200)}
  pintar();
}
function estadoVis(p){var v=panVis(p);if(v!==null)return v;var k=clave(p),c=cacheV[k];if(c!==undefined&&visCache[k]!==undefined)visUso[k]=Date.now();return c}
// Mientras el panorama de relieve aún no existe (y no ha fallado), no gastes cupo en trazas sueltas:
// el panorama ya dirá qué se ve a cada distancia. Si falla, se vuelve al método anterior.
function lanzarVis(p){if(usarRelieve&&!pan&&!errRel&&Date.now()>=panBloq)return;if(panVis(p)===null&&cacheV[clave(p)]===undefined)verificar(p)}
// ---- Etiquetas sobre la cámara ----
function fEff(){
  var v=$("cam"),W=innerWidth,H=innerHeight,vw=v.videoWidth||0,vh=v.videoHeight||0;
  var s=vw?Math.max(W/vw,H/vh):1,fv=vw?s*Math.max(vw,vh)/2/Math.tan(FOVL/2*R):H/2/Math.tan(FOVL/2*R);
  // El sobreencuadre del estabilizador también acerca la imagen: cuenta para las etiquetas
  return fv*zoom*(stab?stabEsc:1);
}
var COL={city:"#fb7185",town:"#fbbf24",village:"#fbbf24",hamlet:"#38bdf8",isolated_dwelling:"#38bdf8"},COLPK="#34d399";
// El color indica el tamaño de la localidad (ciudad / pueblo / aldea); el verde queda para los picos
function colorDe(q){return q&&(q.pk||q.pico||q.t==="pico"||q.t==="peak")?COLPK:(COL[q.t]||COL.city)}
// Radio aparente de un pueblo en grados: una ciudad ocupa mucho más horizonte que una aldea
function radPueblo(t,dk){
  var km=t==="city"?2.5:t==="town"?1.2:t==="village"?0.6:0.35;
  return dk>0?Math.atan(km/dk)/R:0;
}
// ---- Picos de montaña (OpenStreetMap, natural=peak) ----
var PK=[],verPicos=false,pkCentro=null,pkCargando=false,pkEstado="",pkProx=0;
// OpenStreetMap suele tener el mismo pico dos veces (dos nodos, o con nombres como «Veleta» y «Pico Veleta»).
// Se queda solo el más alto de cada grupo: mismo nombre a menos de 3 km, o cualquier pico a menos de 300 m.
function nombrePico(n){return n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(function(w){return w&&!/^(pico|cerro|monte|alto|el|la|los|las|de|del)$/.test(w)}).join(" ")}
function quitarDuplicados(lista){
  var orden=lista.slice().sort(function(a,b){return ((b.mio?1:0)-(a.mio?1:0))||(b.e-a.e)}),ok=[];
  orden.forEach(function(q){
    var nq=nombrePico(q.n);
    var dup=ok.some(function(o){
      if(Math.abs(q.la-o.la)>0.03||Math.abs(q.lo-o.lo)>0.06)return false; // más lejos de 3 km: no puede ser duplicado
      var d=dst(q.la,q.lo,o.la,o.lo);
      return d<0.3||(d<3&&o._n===nq);
    });
    if(!dup){q._n=nq;ok.push(q)}
  });
  return ok;
}
// #info no se ve con la cámara activa: los mensajes importantes salen también como aviso
function infoCam(t){$("info").textContent=t;if(document.body.classList.contains("on"))avisar(t,3500)}
function usarPicos(c,aviso){
  var mios=misPicos().map(function(d){return{n:d[0],la:d[1],lo:d[2],e:d[3],mio:1}});
  PK=quitarDuplicados(c.datos.map(function(d){return{n:d[0],la:d[1],lo:d[2],e:d[3]}}).concat(mios));
  PK.forEach(function(q){elevC[ek(q)]=q.e});
  pkCentro={la:c.la,lo:c.lo};pkEstado="ok";
  infoCam("⛰ "+PK.length+" picos cargados"+(aviso||""));
  pintar();
}
// Pide los picos a varios servidores Overpass a la vez; devuelve el primero que responda con datos
function parsePicos(t){
  var out=[];
  t.split("\n").forEach(function(l){
    var k=l.split("|");if(k.length<4)return;
    var a=parseFloat(k[0]),b=parseFloat(k[1]),e=parseFloat(String(k[k.length-1]).replace(",",".")),n=k.slice(2,-1).join("|").trim();
    if(isNaN(a)||isNaN(b)||isNaN(e)||!n)return;
    out.push([n,a,b,e]);
  });
  return out;
}
// Espejos públicos de Overpass. Se prueban de uno en uno, nunca en paralelo,
// y solo europeos: así no se saturan los servidores ni se envían coordenadas
// fuera de la UE. Si uno falla se pasa al siguiente.
var OVERPASS_SV=[
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter"
];
function pedirOverpass(q,parsear,ms){
  var fallos=[],consultaVacia=false;
  async function intentar(i){
    if(i>=OVERPASS_SV.length){
      if(consultaVacia)return [];
      // Los detalles técnicos quedan en la consola; al usuario se le da un mensaje claro
      try{console.info("[Overpass] "+fallos.join(" · "))}catch(e){}
      throw new Error("los servidores públicos no responden ahora mismo; inténtalo de nuevo en unos minutos");
    }
    var u=OVERPASS_SV[i];
    try{
      var t=await fetchT(u,{method:"POST",body:new URLSearchParams({data:q})},ms,async function(r){
        var cuerpo=await r.text();
        var ini=cuerpo.trimStart();
        // Algunos espejos devuelven una página HTML o un JSON de error con estado 200
        if((r.headers.get("content-type")||"").includes("text/html")||ini.startsWith("<")||/^\{\s*"error"/i.test(ini)){
          throw new Error("el servidor devolvió una página en lugar del catálogo");
        }
        return cuerpo;
      });
      var datos=parsear(t);
      if(datos.length)return datos;
      if(t.trim())throw new Error("formato de catálogo desconocido");
      consultaVacia=true;
    }catch(e){fallos.push(new URL(u).host+": "+motivoErr(e))}
    return intentar(i+1);
  }
  return intentar(0);
}
function pedirPicos(q){
  return pedirOverpass(q,parsePicos,25000);
}
// Picos incluidos en la página: se leen una sola vez, la primera vez que se necesitan
var PKALL=null,pkBaseErr=false;
var pkBaseP=null;
function cargarPicosBase(){
  if(PKALL)return Promise.resolve();
  if(pkBaseP)return pkBaseP;
  pkBaseErr=false;
  pkBaseP=leerCatalogo("data/picos.js","DATOS_PICOS").then(function(txt){
    var datos=parsePicos(txt);
    if(!datos.length)throw new Error("Catálogo de cumbres vacío");
    PKALL=datos;
    actualizarConteos();
  }).catch(function(){
    pkBaseErr=true;
    actualizarConteos();
  }).finally(function(){pkBaseP=null});
  return pkBaseP;
}
// Todos los picos de la base local (para la búsqueda por nombre)
function basePicosTodos(){
  if(!PKALL){
    try{
      if(window.DATOS_PICOS){
        PKALL=parsePicos(window.DATOS_PICOS);
        window.DATOS_PICOS=null;
      }
    }catch(e){}
  }
  return PKALL||[];
}
// Carga la base de picos en segundo plano (no bloquea la interfaz)
function precargarPicosBase(){
  return cargarPicosBase().then(function(){basePicosTodos()}).catch(function(){});
}
function picosCerca(la,lo,km){
  var todos=basePicosTodos();
  var dLa=km/111,dLo=km/(111*Math.max(0.2,Math.cos(la*R))),out=[];
  for(var i=0;i<todos.length;i++){var k=todos[i];if(Math.abs(k[1]-la)<dLa&&Math.abs(k[2]-lo)<dLo&&dst(la,lo,k[1],k[2])<=km)out.push(k)}
  return out;
}
async function cargarPicos(){
  if(pkCargando||!pos||Date.now()<pkProx)return;
  var la=pos.latitude,lo=pos.longitude;
  if(pkCentro&&PK.length&&dst(la,lo,pkCentro.la,pkCentro.lo)<20)return;
  pkCargando=true;pkEstado="cargando";infoCam("Buscando picos de la zona…");
  // Primero la base incluida (data/picos.js, sin red); si no hay picos cerca (fuera de España) se pide a OpenStreetMap
  if(!PKALL&&!window.DATOS_PICOS)await cargarPicosBase();
  var locales=picosCerca(la,lo,80);
  var hayMios=misPicos().some(function(d){return dst(la,lo,d[1],d[2])<=80});
  if(locales.length||hayMios){usarPicos({la:la,lo:lo,datos:locales});pkCargando=false;return}
  var c=null;
  try{c=await bdGet("picos")}catch(e){}
  if(c&&c.datos&&c.datos.length&&dst(la,lo,c.la,c.lo)<20){usarPicos(c);pkCargando=false;return}
  var q='[out:csv(::lat,::lon,name,ele;false;"|")][timeout:18];node["natural"="peak"]["name"]["ele"](around:80000,'+la.toFixed(4)+','+lo.toFixed(4)+');out;';
  var datos=null,motivosPk=[];
  // Se prueban los espejos de uno en uno (sin paralelo). Si los dos fallan,
  // se reintenta al moverte o al volver a activar los picos.
  try{datos=await pedirPicos(q)}catch(m){motivosPk=m||[]}
  if(datos&&datos.length){
    c={la:la,lo:lo,datos:datos,fecha:new Date().toLocaleDateString("es-ES")};
    try{await bdSet("picos",c)}catch(e){}
    usarPicos(c);
  }else if(c&&c.datos&&c.datos.length&&dst(la,lo,c.la,c.lo)<60){
    usarPicos(c," (guardados, sin conexión)");
  }else if(datos){
    PK=[];pkCentro=null;pkEstado="sin datos";pkProx=Date.now()+60000;
    infoCam("OpenStreetMap no devolvió cumbres en esta zona.");
    pintar();
  }else{
    pkEstado="error";pkProx=Date.now()+20000;
    infoCam("No pude descargar los picos ("+(motivosPk.slice(0,2).join("; ")||"sin respuesta")+"). Reintentando…");
  }
  pkCargando=false;
}
$("lejosb").onclick=function(){
  alcance=alcance===40?80:40;
  var l=alcance===80;
  this.classList.toggle("act",l);this.setAttribute("aria-pressed",l?"true":"false");
  this.setAttribute("aria-label","Más lejos: alcance "+alcance+" km");
  this.title=l?"Alcance 80 km. Pulsa para volver a 40 km":"Alcance 40 km. Pulsa para ampliar a 80 km";
  avisar(l?"🔭 Ahora ves hasta 80 km."+(DEMLOC?"":" Puede tardar unos segundos en descargar el relieve."):"🔭 Ahora ves hasta 40 km.",4500);
  panBloq=0;$("info").textContent="🔭 Alcance: "+alcance+" km"+(l&&!DEMLOC?" (descargando relieve lejano)":"");
  pintar();
};
$("relb").onclick=function(){
  usarRelieve=!usarRelieve;
  // La silueta del relieve sobre la cámara sigue al botón: Relieve Sí la dibuja,
  // Relieve No la apaga (y también deja de comprobar si las montañas tapan).
  hzSil=usarRelieve;
  this.classList.toggle("act",usarRelieve);this.setAttribute("aria-pressed",usarRelieve?"true":"false");
  this.title=usarRelieve?"Relieve activado: se ocultan los lugares tapados por montañas":"Relieve desactivado: se muestran todos los lugares por dirección";
  avisar(usarRelieve?"🏔 Relieve activado: compruebo si las montañas tapan los pueblos y dibujo su silueta.":"🏔 Relieve desactivado: muestro los pueblos sin comprobar las montañas.",4500);
  panBloq=0;pintar();
  // Si la ventana de búsqueda está abierta, su lista se actualiza al momento
  try{if($("buscar").style.display==="flex")llenarBuscarLista($("buscarTexto").value)}catch(e){}
};
// Captura la vista actual: frame de la cámara + nombres de los pueblos visibles,
// y la guarda como JPEG sin pedir carpeta ni nombre.
$("capturar").onclick=function(){
  if(!document.body.classList.contains("on")){avisar("No hay cámara activa para capturar.",3000);return}
  capturarVista();
};
function capturarVista(){
  var v=$("cam"),W=innerWidth,H=innerHeight;
  if(!v||!v.videoWidth){avisar("La cámara aún no tiene imagen para capturar.",3000);return}
  var c=document.createElement("canvas");
  c.width=W;c.height=H;
  var ctx=c.getContext("2d");
  // Fondo negro por si el video no cubre todo
  ctx.fillStyle="#000";ctx.fillRect(0,0,W,H);
  // Dibuja el frame del vídeo aplicando el zoom CSS (si no es hardware) y el estabilizador
  var vw=v.videoWidth,vh=v.videoHeight,scale=Math.max(W/vw,H/vh),x=(W-vw*scale)/2,y=(H-vh*scale)/2;
  var sCam=(capZoom?1:zoom)*(stab?stabEsc:1),tx=stab?stabX:0,ty=stab?stabY:0;
  ctx.save();
  ctx.translate(W/2+tx,H/2+ty);
  ctx.scale(sCam,sCam);
  ctx.translate(-W/2,-H/2);
  ctx.drawImage(v,x,y,vw*scale,vh*scale);
  ctx.restore();
  // Dibuja la silueta del relieve si está activa
  var s=$("sil");
  if(s&&s.style.display!=="none"&&s.width&&s.height){
    ctx.drawImage(s,0,0,W,H);
  }
  // Dibuja puntos, triángulos y líneas visibles de #etq
  var cont=$("etq"),hijos=cont?cont.children:[];
  for(var hi=0;hi<hijos.length;hi++){
    var hel=hijos[hi];
    if(hel._oc||hel.style.display==="none"||hel.classList.contains("et"))continue;
    var hr=hel.getBoundingClientRect();
    if(hel.classList.contains("pt")){
      var pr=hr.width/2;if(pr<1)continue;
      ctx.save();
      ctx.beginPath();ctx.arc(hr.left+pr,hr.top+pr,pr,0,Math.PI*2);
      ctx.fillStyle=hel.style.backgroundColor||"#fbbf24";ctx.fill();
      ctx.strokeStyle="#fff";ctx.lineWidth=hel.classList.contains("sel")?3:2;ctx.stroke();
      ctx.restore();
    }else if(hel.classList.contains("pk")){
      if(hr.width<2||hr.height<2)continue;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(hr.left+hr.width/2,hr.top);
      ctx.lineTo(hr.left,hr.bottom);
      ctx.lineTo(hr.right,hr.bottom);
      ctx.closePath();
      ctx.fillStyle=hel.classList.contains("sel")?"#fff":"#34d399";ctx.fill();
      ctx.restore();
    }
  }
  // Dibuja cada etiqueta visible sobre el frame
  var ets=document.querySelectorAll("#etq > .et");
  ets.forEach(function(el){
    if(el._oc||el.style.display==="none")return;
    var r=el.getBoundingClientRect();
    if(r.width<1||r.height<1)return;
    var txt=el.textContent||"";
    if(!txt.trim())return;
    var cs=getComputedStyle(el);
    var cx=r.left+r.width/2,cy=r.top+r.height;
    var bc=el.style.borderColor||"#fff";
    var bg=el.style.backgroundColor||"rgba(0,0,0,.82)";
    var rad=Math.min(r.height/2,18);
    ctx.save();
    ctx.translate(cx,cy);
    ctx.translate(-r.width/2,-r.height);
    ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(0,0,r.width,r.height,rad);
    else ctx.rect(0,0,r.width,r.height);
    ctx.shadowColor="rgba(0,0,0,.7)";ctx.shadowBlur=3;
    ctx.fillStyle=bg;ctx.fill();
    ctx.shadowColor="transparent";
    ctx.strokeStyle=bc;ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=cs.color||"#fff";
    ctx.font="bold "+(cs.fontSize||"15px")+" system-ui,sans-serif";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(txt,r.width/2,r.height/2);
    ctx.restore();
  });
  // Guarda la imagen en el móvil para que la galería la muestre
  var nom="pueblos-"+new Date().toISOString().slice(0,19).replace(/[:]/g,"-")+".jpg";
  c.toBlob(function(blob){
    if(!blob){avisar("No se pudo generar la captura.",3000);return}
    guardarEnGaleria(blob,nom);
  },"image/jpeg",0.92);
}

/* Guarda la imagen sin pedir carpeta ni nombre:
   1. En la app Android usa el puente nativo AndroidApp.guardarImagen, que la
      escribe en Pictures/Screenshots: aparece al instante en la galería.
   2. En el navegador/PWA no se puede escribir en la galería desde una web, así
      que se descarga directamente en Descargas (sin diálogos ni selectores). */
async function guardarEnGaleria(blob,nom){
  if(window.AndroidApp && typeof AndroidApp.guardarImagen==="function"){
    try{
      var base64=await blobABase64(blob);
      if(AndroidApp.guardarImagen(base64,nom)==="1"){
        avisar("📷 Guardada en la galería: "+nom,3500);
        recuperarCamara();
        return;
      }
    }catch(e){
      // Si el puente falla se sigue con la descarga normal
    }
  }
  var url=URL.createObjectURL(blob);
  var a=document.createElement("a");
  a.download=nom;a.href=url;
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  setTimeout(function(){URL.revokeObjectURL(url)},2000);
  avisar("📷 Captura guardada en Descargas: "+nom,3500);
  recuperarCamara();
}

function recuperarCamara(){
  // Tras guardar, el móvil puede haber suspendido la cámara: se reactiva si hace falta
  setTimeout(function(){
    try{
      if(!document.body.classList.contains("on"))return;
      var tr=stream&&stream.getVideoTracks&&stream.getVideoTracks()[0];
      if(!tr||tr.readyState==="ended"){stream=null;pista=null;camara(true)}
    }catch(e){}
  },300);
}

function blobABase64(blob){
  return new Promise(function(res,rej){
    var fr=new FileReader();
    fr.onload=function(){
      var s=String(fr.result||"");
      res(s.slice(s.indexOf(",")+1));
    };
    fr.onerror=rej;
    fr.readAsDataURL(blob);
  });
}
// Enciende o apaga «Picos» desde cualquier sitio: su botón, los filtros de pueblo
// o la búsqueda. El botón, el cuerpo (clase «picos») y los otros dos filtros quedan
// siempre coordinados; si se enciende, se descargan los picos de la zona.
function fijarPicos(on){
  on=!!on;
  if(verPicos===on)return;
  verPicos=on;
  $("picosb").classList.toggle("act",on);
  $("picosb").setAttribute("aria-pressed",on?"true":"false");
  document.body.classList.toggle("picos",on);
  if(on){pkProx=0;cargarPicos()}
  actAldeasBtn();
}
$("picosb").onclick=function(){
  fijarPicos(!verPicos);
  pintar();
};
function actAldeasBtn(){
  var s=$("soloPueblos"),c=$("conAldeas");
  if(!s||!c)return;
  // Picos, «Solo pueblos» y «Con aldeas» son excluyentes: al tocar uno se apagan
  // los otros, así que estos dos nunca se deshabilitan ni se quedan en gris.
  s.disabled=false;c.disabled=false;
  s.style.opacity="";c.style.opacity="";
  s.setAttribute("aria-pressed",(!verAldeas&&!verPicos)?"true":"false");
  c.setAttribute("aria-pressed",(verAldeas&&!verPicos)?"true":"false");
  s.title="Se ven solo pueblos (sin aldeas ni caseríos)";
  c.title="Se ven pueblos, aldeas y caseríos";
  s.setAttribute("aria-label","Solo pueblos: "+s.title);
  c.setAttribute("aria-label","Con aldeas: "+c.title);
}
// Al activar una búsqueda, los filtros se ponen solos como lo buscado:
// un pueblo deja «Solo pueblos», una aldea pone «Con aldeas» y un pico enciende «Picos».
function filtroSegunTipo(t){
  var aldea=(t==="hamlet"||t==="isolated_dwelling");
  fijarPicos(t==="pico");
  verAldeas=aldea;
  actAldeasBtn();
}
// Pico bajo la mira: dentro del campo vertical de la camara y lo mas centrado
// posible en pantalla (distancia angular 2D), no solo el que menos se desvia en
// horizontal. Asi una cumbre cercana que asoma muy alta no le gana a la que de
// verdad estas apuntando. La altura aparente lleva la correccion de curvatura.
// Pico elegido por la mira. Se guarda el anterior para no cambiar de pico con
// cada temblor de la brújula: si el anterior sigue en la mira y no pierde por
// mucho, se mantiene hasta 2,5 s. Así el panel grande y su etiqueta no parpadean.
var pkSel=null,pkSelT=0;
function picoMira(pe,hdc){
  var z=(typeof zoom==="number"&&zoom>1)?zoom:1;
  var best=null,bs=1e9,prev=null,prevSc=1e9,i,k,dd,dk,vv,sc,el,dv,tol=Math.max(0.65,tolMira()/z);
  var f=fEff(),vMax=Math.atan(innerHeight*0.5/f)/R+3;
  var h0=pan?pan.H0:(pos&&typeof pos.altitude==="number"&&isFinite(pos.altitude)?pos.altitude+2:null);
  for(i=0;i<PK.length;i++){
    k=PK[i];
    if(Math.abs(k.la-pe.latitude)>alcance/110||Math.abs(k.lo-pe.longitude)>alcance/(110*Math.max(0.01,Math.cos(pe.latitude*R))))continue;
    dd=Math.abs(envolver(brg(pe.latitude,pe.longitude,k.la,k.lo)-hdc));
    if(dd>tol)continue;
    dk=dst(pe.latitude,pe.longitude,k.la,k.lo);
    if(dk<0.5||dk>alcance)continue;
    vv=panVis(k);if(vv===null||vv===undefined)vv=(pan?true:dk<=10);
    if(vv!==true)continue;
    dv=0;
    if(h0!==null){
      el=Math.atan2(k.e-h0-Math.pow(dk*1000,2)*CURVATURA,dk*1000)/R;
      dv=Math.abs(el-pitF);
      if(dv>vMax)continue; // ni siquiera cabe en el encuadre vertical
    }
    sc=Math.sqrt(dd*dd+0.6*dv*dv)-k.e/10000; // centrado en pantalla; a igualdad, el mas alto
    if(pkSel&&k.n===pkSel.n&&Math.abs(k.la-pkSel.la)<1e-6&&Math.abs(k.lo-pkSel.lo)<1e-6){prev={n:k.n,la:k.la,lo:k.lo,e:k.e,dk:dk,t:"pico",pk:true};prevSc=sc}
    if(sc<bs){bs=sc;best={n:k.n,la:k.la,lo:k.lo,e:k.e,dk:dk,t:"pico",pk:true}}
  }
  if(best&&prev&&prev.n!==best.n&&prevSc<=bs+0.8&&Date.now()-pkSelT<2500){best=prev;bs=prevSc}
  if(best&&(!pkSel||pkSel.n!==best.n||Math.abs(pkSel.la-best.la)>1e-6||Math.abs(pkSel.lo-best.lo)>1e-6))pkSelT=Date.now();
  pkSel=best?{n:best.n,la:best.la,lo:best.lo,t:"pico",pk:true,e:best.e,k:best.dk,dk:best.dk}:null;
  return pkSel;
}
// Los nombres muy largos no caben en una etiqueta: se cortan por palabra completa.
// El nombre entero sigue en el panel y al tocar (etqHit guarda el original).
function rotular(n,max){
  n=String(n||"").trim();
  if(n.length<=max)return n;
  var c=n.slice(0,max+1),sp=c.lastIndexOf(" ");
  c=sp>=Math.floor(max*0.55)?n.slice(0,sp):n.slice(0,max);
  return c.replace(/[\s,;:.\-–—]+$/,"")+"…";
}
function etiquetas(pe,hdc,pm){
  var W=innerWidth,H=innerHeight,f=fEff(),med=Math.atan((W/2)/f)/R+3,c=[],i;
  // Nivel de apilado de cada etiqueta en el fotograma anterior: así un nombre no salta
  // de altura cuando entran o salen otros al girar el móvil.
  var nivel={};
  var dLa=alcance/110,dLo=alcance/(110*Math.max(0.01,Math.cos(pe.latitude*R)));
  var cand=verPicos?[]:enRecuadro(pe.latitude,pe.longitude,dLa,dLo);
  for(i=0;i<cand.length;i++){
    var p=cand[i],t=p[3]||"city",corto=(t==="hamlet"||t==="isolated_dwelling");
    if(corto&&!verAldeas)continue;
    if(Math.abs(p[1]-pe.latitude)>dLa||Math.abs(p[2]-pe.longitude)>dLo)continue;
    var d=envolver(brg(pe.latitude,pe.longitude,p[1],p[2])-hdc);
    var dk=dst(pe.latitude,pe.longitude,p[1],p[2]);
    if(dk<0.4||dk>alcance||(corto&&dk>12))continue;
    // Un pueblo no es un punto: ocupa una porción del horizonte. La etiqueta se mantiene
    // mientras se vea parte de él, no solo mientras su centro esté en el encuadre.
    var rad=radPueblo(t,dk);
    if(Math.abs(d)-rad>med)continue;
    c.push({n:p[0],la:p[1],lo:p[2],t:t,dk:dk,d:d,rad:rad,sel:!!(selVis&&selVis.n===p[0]&&Math.abs(selVis.la-p[1])<1e-6&&Math.abs(selVis.lo-p[2])<1e-6),tap:!!(tapSel&&tapSel.n===p[0]&&Math.abs(tapSel.la-p[1])<1e-6&&Math.abs(tapSel.lo-p[2])<1e-6)});
  }
  // El pueblo señalado por la mira va primero y siempre se dibuja
  c.sort(function(a,b){return ((b.sel||b.tap)?1:0)-((a.sel||a.tap)?1:0)||a.dk-b.dk});
  etqHit=[];
  var out=[],used=[],fc=0,fp=0,fa=0;
  // Las etiquetas no se colocan debajo del panel superior (quedarían tapadas)
  var topMin=document.body.classList.contains("on")?document.querySelector("main").getBoundingClientRect().bottom+4:0;
  // Tampoco debajo de la pestaña de plegar (sobresale del panel) ni de la leyenda lateral
  function obst(id){
    var e=$(id);if(!e)return;
    var s=getComputedStyle(e);if(s.display==="none"||s.visibility==="hidden"||parseFloat(s.opacity)===0)return;
    var r=e.getBoundingClientRect();if(r.width>2&&r.height>2)used.push({a:r.left-3,b:r.right+3,c:r.top-3,d:r.bottom+3});
  }
  obst("plegar");obst("leyenda");
  function esPm(q,p){return !!(p&&q.n===p.n&&Math.abs(q.la-p.la)<1e-6&&Math.abs(q.lo-p.lo)<1e-6)}
  function hueco(x,w,yb,id){
    // Primero se prueba la altura que tenía esta misma etiqueta: así se queda quieta
    var pref=(id!=null&&etqNivel[id]!=null)?etqNivel[id]:0,orden=[pref],L,j;
    for(j=0;j<6;j++)if(j!==pref)orden.push(j);
    for(j=0;j<orden.length;j++){
      L=orden[j];
      // La etiqueta mide 33 px de alto (15 px de letra, 4 px de relleno y 2 px de borde):
      // se reservan 34 para que dos etiquetas nunca se toquen y no se pierdan más de las necesarias.
      var y2=yb-L*36,r={a:x-w/2-3,b:x+w/2+3,c:y2-34,d:y2};
      if(r.c<topMin)continue;
      if(!used.some(function(o){return r.a<o.b&&r.b>o.a&&r.c<o.d&&r.d>o.c})){used.push(r);if(id!=null)nivel[id]=L;return L}
    }
    return -1;
  }
  function elev(q,e,dk){return(pan&&typeof e==="number")?Math.atan2(e-pan.H0-Math.pow(dk*1000,2)*CURVATURA,dk*1000):0}
  var n=0;
  for(i=0;i<c.length&&n<14;i++){
    var q=c[i],v=(q.sel||q.tap)?true:panVis(q);
    // Solo se oculta cuando el relieve dice claramente que no se ve. Si no hay dato
    // (elevación pendiente, o el punto se sale del panorama mientras se gira) la
    // etiqueta se mantiene: antes desaparecía y volvía a aparecer al girar.
    if(v===null||v===undefined)v=(pan?true:q.dk<=10);
    if(v!==true)continue;
    var x=W/2+f*Math.tan(q.d*R);
    // Si el centro del pueblo queda fuera de la pantalla, la línea apunta al borde:
    // así se ve hacia dónde está aunque el pueblo sea muy grande.
    var ax=Math.max(4,Math.min(W-4,x));
    // Ancho estimado de la etiqueta (nombre + distancia) y centro limitado al borde:
    // así ninguna etiqueta se corta por la izquierda ni por la derecha.
    var nom=rotular(q.n,(q.sel||q.tap)?26:20);
    var dtx=(q.dk<10?q.dk.toFixed(1):Math.round(q.dk))+" km";
    var w=Math.round(8.5*nom.length+6.5*dtx.length+34);
    if(q.sel||q.tap)w=Math.round(w*1.2); // la etiqueta seleccionada usa 18 px
    var lx=Math.max(w/2+6,Math.min(W-w/2-6,x));
    var e=elevC[ek(q)],el=(pan&&typeof e==="number")?Math.atan2(e+10-pan.H0-Math.pow(q.dk*1000,2)*CURVATURA,q.dk*1000):0;
    var y=H/2-f*Math.tan(el-pitF*R),col=colorDe(q);
    var L=hueco(lx,w,y-8,q.n+"|"+q.la+"|"+q.lo);
    if(L<0){if(!q.sel&&!q.tap)continue;L=0}
    var ty=y-8-L*36;n++;
    if(q.t==="city")fc=1;else if(q.t==="hamlet"||q.t==="isolated_dwelling")fa=1;else fp=1;
    // El indicador une SIEMPRE la etiqueta con el punto del pueblo, aunque la etiqueta
    // tenga que arrimarse al borde de la pantalla (antes se perdía y quedaba suelta).
    out.push({k:"ln",x:Math.round(lx),y:Math.round(ty),h:Math.max(0,Math.round(y-ty)),dx:Math.round(ax-lx),c:col});
    out.push({k:"pt",x:Math.round(x),y:Math.round(y),c:col,sel:q.sel||q.tap});
    etqHit.push({n:q.n,la:q.la,lo:q.lo,t:q.t,dk:q.dk,x:lx,y:y,ty:ty,w:w});
    out.push({k:"et",x:Math.round(lx),y:Math.round(ty),c:col,sel:q.sel||q.tap,html:esc(nom)+'<small> '+(q.dk<10?q.dk.toFixed(1):Math.round(q.dk))+' km</small>'});
  }
  // Picos de montaña visibles (los más altos primero)
  if(verPicos&&PK.length&&pan){
    var cp=[];
    for(i=0;i<PK.length;i++){
      var k=PK[i];
      if(Math.abs(k.la-pe.latitude)>dLa||Math.abs(k.lo-pe.longitude)>dLo)continue;
      var dd=envolver(brg(pe.latitude,pe.longitude,k.la,k.lo)-hdc);
      if(Math.abs(dd)>med)continue;
      var dkk=dst(pe.latitude,pe.longitude,k.la,k.lo);
      if(dkk<0.5||dkk>alcance)continue;
      cp.push({n:k.n,la:k.la,lo:k.lo,e:k.e,dk:dkk,d:dd});
    }
    // El pico de la mira (o el tocado) va primero y siempre se dibuja
    cp.sort(function(a,b){var A=esPm(a,pm)||esPm(a,tapPico),B=esPm(b,pm)||esPm(b,tapPico);return (B?1:0)-(A?1:0)||b.e-a.e});
    var np=0;
    for(i=0;i<cp.length&&np<12;i++){
      var m=cp[i],vv=panVis(m),esSel=esPm(m,pm)||esPm(m,tapPico);
      // Sin dato del panorama (altura pendiente o punto fuera de él al girar) el pico se mantiene
      if(vv===null||vv===undefined)vv=(pan?true:m.dk<=10);
      if(vv!==true)continue;
      var px=W/2+f*Math.tan(m.d*R),py=H/2-f*Math.tan(elev(m,m.e,m.dk)-pitF*R);
      if(py<topMin+14||py>H-100){
        if(!esSel)continue;
        // El pico elegido puede quedar tras el panel o fuera de abajo: su nombre se ve igual
        py=Math.max(topMin+22,Math.min(H-96,py));
      }
      var txt='▲ '+rotular(m.n,esSel?26:20),sub=' '+Math.round(m.e).toLocaleString("es-ES")+' m · '+(m.dk<10?m.dk.toFixed(1):Math.round(m.dk))+' km',pw=Math.round(8*(txt.length+sub.length)*0.95+24);
      var lpx=Math.max(pw/2+6,Math.min(W-pw/2-6,px));
      var PL=hueco(lpx,pw,py-10,m.n+"|"+m.la+"|"+m.lo);
      if(PL<0){if(!esSel)continue;PL=0}
      var pty=py-10-PL*36;np++;
      out.push({k:"ln",x:Math.round(lpx),y:Math.round(pty),h:Math.max(0,Math.round(py-pty)),dx:Math.round(px-lpx),c:COLPK});
      out.push({k:"pk",x:Math.round(px),y:Math.round(py),sel:esSel});
      etqHit.push({n:m.n,la:m.la,lo:m.lo,e:m.e,dk:m.dk,x:lpx,y:py,ty:pty,w:pw,pico:true,sel:esSel});
      out.push({k:"et",x:Math.round(lpx),y:Math.round(pty),c:COLPK,sel:esSel,pico:true,html:esc(txt)+'<small>'+esc(sub)+'</small>'});
    }
  }
  etqNivel=nivel;
  leyenda(fc,fp,fa,!!np);
  pintarEtq(out);
}
// Altura de apilado que tenía cada etiqueta en el fotograma anterior
var etqNivel={};
var legC="";
// La leyenda solo muestra los tipos de localidad que hay dibujados en este momento (y los picos si se ven)
function leyenda(c,p,a,k){
  var key=(c?1:0)+""+(p?1:0)+(a?1:0)+(k?1:0);
  if(key===legC)return;legC=key;
  $("lgC").className=c?"v":"";$("lgP").className=p?"v":"";$("lgA").className=a?"v":"";$("lgK").className=k?"v":"";
  $("leyenda").className=(c||p||a||k)?"":"vacia";
}
// Los elementos de las etiquetas se crean una vez y se reutilizan; solo se escribe lo que cambia y se mueven con transform
var etqPool={ln:[],pt:[],pk:[],et:[]};
function pintarEtq(out){
  var cont=$("etq"),n={ln:0,pt:0,pk:0,et:0},i,o,el,pool,v,t;
  for(i=0;i<out.length;i++){
    o=out[i];pool=etqPool[o.k];el=pool[n[o.k]];
    if(!el){el=document.createElement(o.k==="et"?"div":"i");el.className=o.k;el._cl=o.k;cont.appendChild(el);pool.push(el)}
    n[o.k]++;
    if(el._oc){el.style.display="";el._oc=false}
    v=o.k+(o.sel?" sel":"")+(o.pico?" pico":"");
    if(el._cl!==v){el.className=v;el._cl=v}
    // La línea de unión puede ir en diagonal cuando la etiqueta se arrima al borde
    var rot=(o.k==="ln"&&o.dx)?" rotate("+(Math.round(Math.atan2(-o.dx,o.h)*1800/Math.PI)/10)+"deg)":"";
    t="translate("+o.x+"px,"+o.y+"px)"+rot+(o.k==="et"?" translate(-50%,-100%)":"");
    if(el._tr!==t){el.style.transform=t;el._tr=t}
    if(o.k==="ln"){
      var hl=o.dx?Math.round(Math.sqrt(o.h*o.h+o.dx*o.dx)):o.h;
      if(el._h!==hl){el.style.height=hl+"px";el._h=hl}
      if(el._co!==o.c){el.style.background=o.c;el._co=o.c}
    }else if(o.k==="pt"){
      if(el._co!==o.c){el.style.background=o.c;el._co=o.c}
    }else if(o.k==="et"){
      v=o.c+"|"+(o.sel?1:0);
      if(el._co!==v){el.style.borderColor=o.c;el.style.background=o.sel?o.c:"";el._co=v}
      if(el._html!==o.html){el.innerHTML=o.html;el._html=o.html}
    }
  }
  ocultarSobrantes(n);
}
function ocultarSobrantes(n){
  for(var k in etqPool){var pool=etqPool[k],used=n?n[k]:0;for(var i=used;i<pool.length;i++){if(!pool[i]._oc){pool[i].style.display="none";pool[i]._oc=true}}}
}
function limpiarEtq(){etqHit=[];etqNivel={};ocultarSobrantes(null);leyenda(0,0,0,0)}
// ---- Alinear la brújula con el horizonte ----
function skyline(g,w,h){
  var E=[],x,y,k,lim=Math.floor(h*0.85);
  for(y=0;y<h;y++)E.push(new Float32Array(w));
  for(x=0;x<w;x++)for(y=3;y<lim;y++){var a=0,b=0;for(k=1;k<=3;k++){a+=g[(y-k)*w+x];b+=g[(y+k-1)*w+x]}E[y][x]=Math.abs(a-b)/3}
  var dp=[],bk=[];
  for(x=0;x<w;x++){dp.push(new Float32Array(h));bk.push(new Int16Array(h))}
  for(y=0;y<h;y++)dp[0][y]=E[y][0];
  for(x=1;x<w;x++)for(y=0;y<lim;y++){
    var best=-1e9,by=y;
    for(var dy=-2;dy<=2;dy++){var yy=y+dy;if(yy<0||yy>=lim)continue;var s=dp[x-1][yy]-1.5*Math.abs(dy);if(s>best){best=s;by=yy}}
    dp[x][y]=best+E[y][x];bk[x][y]=by;
  }
  var ye=0;for(y=0;y<lim;y++)if(dp[w-1][y]>dp[w-1][ye])ye=y;
  var ys=new Array(w),tot=0;
  for(x=w-1;x>=0;x--){ys[x]=ye;tot+=E[ye][x];if(x>0)ye=bk[x][ye]}
  return{y:ys,fuerza:tot/w};
}
function mediana(a){if(!a.length)return 0;var b=a.slice().sort(function(m,n){return m-n});return b[Math.floor(b.length/2)]}
// Busca cuánto hay que girar el rumbo (±15°) para que la silueta de la imagen coincida con la calculada del relieve
function ajusteHorizonte(ys,w,h,vw,vh,pitRad,hdc){
  var fv=Math.max(vw,vh)/2/Math.tan(FOVL/2*R),e=[],dz=[],x;
  for(x=0;x<w;x++){
    dz.push(Math.atan(((x+0.5)*vw/w-vw/2)/(fv*Math.cos(pitRad)))/R);
    e.push(pitRad+Math.atan((vh/2-ys[x]*vh/h)/fv));
  }
  var errs=[],mejor=null,s;
  for(s=-15;s<=15;s+=0.5){
    var r=[],mn=9,mx=-9;
    for(x=0;x<w;x++){var m=Smod(hdc+s+dz[x]);if(m===null)continue;r.push(e[x]-m);if(m<mn)mn=m;if(m>mx)mx=m}
    if(r.length<w*0.6||(mx-mn)<0.026)continue;
    var b=mediana(r),er=0;r.forEach(function(v){er+=Math.abs(v-b)});er/=r.length;
    errs.push(er);
    if(!mejor||er<mejor.err)mejor={s:s,err:er};
  }
  if(!mejor||errs.length<20)return null;
  mejor.conf=1-mejor.err/mediana(errs);
  return mejor;
}
var cvGris=null,ctxGris=null;
function capturarGris(w){
  var v=$("cam");if(!v.videoWidth)return null;
  var h=Math.round(w*v.videoHeight/v.videoWidth);
  if(!cvGris){cvGris=document.createElement("canvas");ctxGris=cvGris.getContext("2d",{willReadFrequently:true})}
  if(cvGris.width!==w||cvGris.height!==h){cvGris.width=w;cvGris.height=h}
  var ctx=ctxGris;ctx.drawImage(v,0,0,w,h);
  var d=ctx.getImageData(0,0,w,h).data,g=new Float32Array(w*h);
  for(var i=0;i<w*h;i++)g[i]=0.299*d[4*i]+0.587*d[4*i+1]+0.114*d[4*i+2];
  return{g:g,w:w,h:h};
}
$("calhor").onclick=function(){
  var st=$("calst");
  if(!pan){st.textContent="Aún no tengo el relieve de la zona. Espera unos segundos y vuelve a pulsar.";return}
  if(zoom>1.05){st.textContent="Pon el zoom en ×1 para alinear con el horizonte.";return}
  var im=capturarGris(96);
  if(!im){st.textContent="La cámara no está lista.";return}
  var sk=skyline(im.g,im.w,im.h);
  if(sk.fuerza<8){st.textContent="No veo un horizonte claro entre cielo y terreno. Apunta a un horizonte despejado.";return}
  var v=$("cam"),r=ajusteHorizonte(sk.y,im.w,im.h,v.videoWidth,v.videoHeight,pit*R,rumboC());
  if(!r){st.textContent="El horizonte es demasiado plano para compararlo. Prueba hacia unas montañas.";return}
  if(r.conf<0.3||Math.abs(r.s)>=14.5){st.textContent="No coincide con claridad (confianza "+Math.round(r.conf*100)+"%). Mantén el móvil recto y prueba otra vez.";return}
  var o=envolver(offPara(hd)+hzPara(hd)+r.s);
  off=envolver(off+hzPara(hd)+r.s);ponerTab(hd,o);
  finCal("✓ Alineado con el horizonte ("+fmtOff(o)+", confianza "+Math.round(r.conf*100)+"%)");
};
// ---- Corrección automática del rumbo con el horizonte de la cámara ----
// Cada 1,5 s compara la silueta cielo/terreno de la imagen con la calculada del relieve. Solo se acepta
// si la confianza es alta y dos capturas seguidas coinciden; la corrección se aplica poco a poco, vale
// para la zona de rumbos donde se midió y no se guarda (la calibración guardada no se toca).
// La corrección del rumbo con el horizonte es siempre automática (ya no hay
// interruptor). La silueta del relieve se dibuja solo con «Relieve: Sí».
var hzAuto=true,hzSil=usarRelieve,hzOff=0,hzH=0,hzT=0,hzConf=0,hzPrev=null,hzDet=null;
// La corrección vale entera cerca del rumbo donde se midió y se desvanece al girar más de 30° (a 90° ya no cuenta)
function hzPara(h){if(!hzAuto||!hzOff)return 0;var d=dif(h,hzH);return d<=30?hzOff:d>=90?0:hzOff*(90-d)/60}
function rumboC(){return (hd+offPara(hd)+hzPara(hd)+declinacion()+720)%360}
function horizonteAuto(){
  if(!hzAuto||!pos||!pan||panEnCurso||modoCoche||document.hidden||!document.body.classList.contains("on"))return;
  if($("cal").style.display==="block"||zoom>1.05||pit<-25||pit>15)return;
  var hc=rumboC();if(Math.abs(envolver(hc-pan.c))>20)return;
  var h0=hd,im=capturarGris(96);if(!im)return;
  var sk=skyline(im.g,im.w,im.h);
  hzDet={y:sk.y,w:im.w,h:im.h,t:Date.now(),ok:false};
  if(sk.fuerza<10){hzPrev=null;return}
  if(dif(hd,h0)>2){hzPrev=null;return} // el móvil se movía durante la captura
  var v=$("cam"),r=ajusteHorizonte(sk.y,im.w,im.h,v.videoWidth,v.videoHeight,pitF*R,hc);
  if(!r||r.conf<0.62||Math.abs(r.s)>=14){hzPrev=null;return}
  hzDet.ok=true;
  // r.s es lo que falta girar respecto al rumbo corregido actual; exijo que dos capturas coincidan (±2°)
  var obj=envolver(hzPara(hd)+r.s);
  if(hzPrev===null||Math.abs(envolver(obj-hzPrev))>2){hzPrev=obj;return}
  var base=hzPara(hd),calManual=!!(off||Object.keys(tab).length),lim=calManual?6:15,peso=calManual?0.3:0.45;
  hzOff=Math.max(-lim,Math.min(lim,envolver(base+peso*envolver(obj-base))));
  hzH=hd;hzT=Date.now();hzConf=r.conf;hzPrev=obj;
  pintar();
}
setInterval(horizonteAuto,1500);
// Calibración automática de horizonte: cada 15 s si el móvil está nivelado
setInterval(horizonteAutoCal,15000);
// Toggle calibración automática horizonte
if($("hzAutoCal"))$("hzAutoCal").onchange=function(){hzAutoCal=this.checked;try{localStorage.setItem("hzAutoCal",this.checked?"1":"0")}catch(e){}};
try{var hzAC=localStorage.getItem("hzAutoCal");if(hzAC==="0"){hzAutoCal=false;if($("hzAutoCal"))$("hzAutoCal").checked=false}}catch(e){}
// Dibuja sobre la cámara la silueta calculada del relieve (cian) y la detectada en la imagen
// (amarilla, solo cuando la detección es fiable y coincide con el relieve calculado)
function dibujarSilueta(hdc){
  var c=$("sil"),W=innerWidth,H=innerHeight,dpr=Math.min(2,window.devicePixelRatio||1);
  var vis=hzSil&&pan&&document.body.classList.contains("on");
  c.style.display=vis?"block":"none";if(!vis)return;
  if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr)}
  var x,ctx=c.getContext("2d"),f=fEff(),pr=pitF*R,dib=false;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);ctx.lineWidth=2.5;ctx.lineJoin="round";
  ctx.strokeStyle="rgba(0,245,212,.95)";ctx.setLineDash([8,6]);ctx.beginPath();
  for(x=0;x<=W;x+=4){
    var m=Smod(hdc+Math.atan((x-W/2)/f)/R);
    if(m===null){dib=false;continue}
    var y=H/2-f*Math.tan(m-pr);
    if(dib)ctx.lineTo(x,y);else{ctx.moveTo(x,y);dib=true}
  }
  ctx.stroke();ctx.setLineDash([]);
  var v=$("cam");
  if(hzDet&&Date.now()-hzDet.t<3000&&v.videoWidth&&zoom<=1.05){
    var vw=v.videoWidth,vh=v.videoHeight,s=Math.max(W/vw,H/vh);
    ctx.strokeStyle=hzDet.ok?"rgba(255,226,89,.9)":"rgba(255,255,255,.35)";ctx.beginPath();
    for(x=0;x<hzDet.w;x++){
      var sx=W/2+((x+0.5)*vw/hzDet.w-vw/2)*s,sy=H/2+(hzDet.y[x]*vh/hzDet.h-vh/2)*s;
      if(x)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);
    }
    ctx.stroke();
  }
}
function motivoErr(e){
  var m=e&&e.message||"", n=e&&e.name||"";
  if(n==="AbortError"||/abort/i.test(m))return "tiempo agotado";
  if(/^HTTP 5\d\d/.test(m))return "el servidor está saturado";
  if(/^HTTP 4\d\d/.test(m))return "el servidor rechazó la consulta";
  if(/limit exceeded|too many requests|429/i.test(m))return "límite de consultas alcanzado, se reintenta solo";
  if(m&&m!=="Load failed"&&m!=="Failed to fetch")return m;
  return "sin conexión o bloqueado";
}
$("probar").onclick=async function(){
  var B=$("probar"),RES=$("probres");
  if(B.disabled)return;
  B.disabled=true;RES.textContent="Probando el servicio de relieve (Open-Meteo)…";
  var la=[37.13,37.14],lo=[-3.7,-3.69],out=[],ok=false,pruebas=[["Open-Meteo",viaOM]];
  try{
    for(var i=0;i<pruebas.length;i++){
      try{
        var a=await pruebas[i][1](la,lo);
        out.push("✓ "+pruebas[i][0]+": funciona");ok=true;
      }catch(e){out.push("✗ "+pruebas[i][0]+": "+motivoErr(e))}
      RES.innerHTML=out.map(esc).join("<br>")+(i<pruebas.length-1?"<br>Probando…":"");
    }
    if(ok){bloqRel=0;errRel=""}
    RES.innerHTML=out.map(esc).join("<br>")+"<br>"+(ok?"✓ Relieve disponible":"✗ Sin datos de relieve: comprueba la conexión");
  }catch(e){RES.textContent="Error en la prueba: "+motivoErr(e)}
  B.disabled=false;
};
// ================= Añadir lugares y actualizar desde OpenStreetMap =================
var TIPO_ETQ={city:"Ciudad",town:"Villa o ciudad pequeña",village:"Pueblo",hamlet:"Aldea",isolated_dwelling:"Caserío",peak:"Pico"};
var TIPO_OSM={city:"city",town:"town",village:"village",hamlet:"hamlet",isolated_dwelling:"isolated_dwelling"};
function tipoOSM(v){return TIPO_OSM[v]||"hamlet"}
function lugarDesde(la,lo,az,km){
  var c=Math.max(0.05,Math.cos(la*R));
  return [la+km*Math.cos(az*R)/111.32,lo+km*Math.sin(az*R)/(111.32*c)];
}
function fmtKm(d){return d<1?Math.round(d*1000)+" m":d.toFixed(d<10?1:0)+" km"}
function plural(n,s,p){return n+" "+(n===1?s:p)}
// Índice rápido para no repetir lugares que ya están en la base
function indexarPuntos(lista,kmNom){
  var nom=Object.create(null),g=new Map(),G=0.1;
  function key(i,j){return i*4000+j}
  function add(q){
    var k=normNombre(q[0]);(nom[k]=nom[k]||[]).push(q);
    var c=key(Math.floor(q[1]/G),Math.floor(q[2]/G)),a=g.get(c);
    if(a)a.push(q);else g.set(c,[q]);
  }
  lista.forEach(add);
  return{
    hay:function(n,la,lo){
      var nn=normNombre(n),a=nom[nn]||[],i;
      for(i=0;i<a.length;i++)if(dst(la,lo,a[i][1],a[i][2])<kmNom)return true;
      var i0=Math.floor((la-0.006)/G),i1=Math.floor((la+0.006)/G),j0=Math.floor((lo-0.006)/G),j1=Math.floor((lo+0.006)/G);
      for(i=i0;i<=i1;i++)for(var j=j0;j<=j1;j++){
        var c=g.get(key(i,j));
        if(c)for(var k=0;k<c.length;k++)if(dst(la,lo,c[k][1],c[k][2])<0.3)return true;
      }
      return false;
    },
    add:add
  };
}
// Pide a varios servidores Overpass a la vez y devuelve el primero que responda.
// Se usa CSV (no JSON): la respuesta pesa mucho menos y llega antes.
function parseOSM(t){
  var out=[];
  t.split("\n").forEach(function(l){
    l=l.trim();if(!l)return;
    var k=l.split("|");
    if(k.length<5)return;
    var la=parseFloat(k[0]),lo=parseFloat(k[1]),n=(k[2]||"").trim(),pl=(k[3]||"").trim(),nat=(k[4]||"").trim();
    if(!isFinite(la)||!isFinite(lo)||!n)return;
    if(nat==="peak"){
      var e=parseFloat(String(k[5]||"").replace(",","."));
      out.push({n:n,la:la,lo:lo,pk:1,e:isFinite(e)&&e>0?Math.round(e):0});
    }else if(pl){
      out.push({n:n,la:la,lo:lo,t:tipoOSM(pl)});
    }
  });
  return out;
}
function pedirOSM(q){
  return pedirOverpass(q,parseOSM,35000);
}
function consultaOSM(la,lo){
  var p=la.toFixed(3)+","+lo.toFixed(3);
  return '[out:csv(::lat,::lon,name,place,natural,ele;false;"|")][timeout:25];(node["place"~"^(city|town|village|hamlet|isolated_dwelling|locality)$"]["name"](around:8000,'+p+');node["natural"="peak"]["name"](around:20000,'+p+'););out;';
}
function osmEstado(t){
  try{$("osmres").textContent=t}catch(e){}
  try{$("aosmres").textContent=t}catch(e){}
}
var osmActualizando=false;
async function actualizarOSM(btnId){
  var B=$(btnId||"osmact"),P0=pos||(posGuardada()||{}).coords;
  if(osmActualizando)return;
  osmActualizando=true;
  if(B)B.disabled=true;
  // Como la app antigua: los permisos se piden al actualizar desde OpenStreetMap
  await pedirPermisosAndroid();
  // Si no hay ubicación, se pide: el botón no deja de funcionar por eso
  if(!P0){
    osmEstado("Pidiendo tu ubicación… (acepta el permiso del móvil)");
    try{
      var p=await pedirPos({enableHighAccuracy:true,timeout:20000,maximumAge:60000},21000);
      if(p&&!p.error){P0=p.coords;pos=P0;ultimaPos=P0;posT=Date.now();guardarPosUbic(P0)}
      else{
        osmEstado("La ubicación está desactivada: actívala en los ajustes del móvil. Esperando…");
        var pu=await esperarUbicacion(p&&p.error);
        if(pu&&!pu.error){P0=pu.coords;pos=P0;ultimaPos=P0;posT=Date.now();guardarPosUbic(P0)}
      }
    }catch(e){}
    if(!P0){
      osmEstado("No se pudo obtener la ubicación. Activa el GPS del móvil y vuelve a intentarlo.");
      if(B)B.disabled=false;
      osmActualizando=false;
      liberarPermisosAndroid();
      return;
    }
  }
  osmEstado("Consultando OpenStreetMap (15 km alrededor y picos hasta 50 km)…");
  try{
    await cargarCatalogoPueblos();
    var els=await pedirOSM(consultaOSM(P0.latitude,P0.longitude));
    // La base de picos incluida sirve para no volver a añadir los que ya están
    if(!PKALL&&!window.DATOS_PICOS)await cargarPicosBase();
    var basePk=picosCerca(P0.latitude,P0.longitude,80);
    var existentes=(BD||[]).concat(MIS.filter(function(m){return !m.pk}).map(function(m){return[m.n,m.la,m.lo,m.t||"hamlet"]})).concat(OSMX.filter(function(m){return !m.pk}).map(function(m){return[m.n,m.la,m.lo,m.t||"hamlet"]}));
    var ix=indexarPuntos(existentes,2);
    var picosYa=basePk.concat(misPicos());
    var ixPk=indexarPuntos(picosYa,3);
    var nuevos=[],picos=[],sinAlt=0;
    els.forEach(function(q){
      if(q.pk){
        if(ixPk.hay(q.n,q.la,q.lo))return;
        // I7: solo añadir picos con elevación válida (>0)
        if(typeof q.e==="number"&&q.e>0){ixPk.add([q.n,q.la,q.lo,q.e]);picos.push(q)}
      }else{
        if(ix.hay(q.n,q.la,q.lo))return;
        ix.add([q.n,q.la,q.lo,q.t]);nuevos.push(q);
      }
    });
    // Picos sin etiqueta «ele»: se pide la altura a Open-Meteo (máx. 300)
    var faltan=picos.filter(function(q){return !q.e}).slice(0,300);
    for(var i=0;i<faltan.length;i+=100){
      var lote=faltan.slice(i,i+100);
      var al=await altitudes(lote.map(function(q){return q.la.toFixed(5)}),lote.map(function(q){return q.lo.toFixed(5)}));
      if(!al||!al.h)break;
      lote.forEach(function(q,j){var v=al.h&&al.h[j];if(isFinite(v)&&v>0)q.e=Math.round(v)});
    }
    picos=picos.filter(function(q){if(q.e>0)return true;sinAlt++;return false});
    var nN=0,nP=0;
    await mutarLugares(function(datos){
      var juntar=nuevosLugares(datos.mis.concat(datos.osm),nuevos.concat(picos));
      nP=juntar.filter(function(m){return m.pk}).length;
      nN=juntar.length-nP;
      datos.osm=datos.osm.concat(juntar).slice(-4000);
    });
    // En la portada no hay cámara: no se pinta la mira ni se escribe en #msg
    if(document.body.classList.contains("on"))pintar();
    pintarLista();
    var total=nN+nP,partes=[];
    if(nN)partes.push(plural(nN,"pueblo","pueblos")+(nN===1?" nuevo":" nuevos"));
    if(nP)partes.push(plural(nP,"pico","picos")+(nP===1?" nuevo":" nuevos"));
    osmEstado(total?("✓ OpenStreetMap: "+partes.join(" y ")+(sinAlt?" ("+plural(sinAlt,"pico","picos")+" sin altura no añadidos)":"")+"."):"OpenStreetMap no tiene nada nuevo alrededor: ya estaba todo en la app.");
    if(document.body.classList.contains("on"))avisar(total?"➕ Añadidos "+partes.join(" y ")+" de OpenStreetMap":"OpenStreetMap: no hay nada nuevo alrededor",5000);
  }catch(e){
    var m=navigator.onLine===false?"no hay conexión a internet":(Array.isArray(e)?e[0]:((e&&e.message)||motivoErr(e)));
    osmEstado("No se pudo consultar OpenStreetMap: "+m+".");
  }finally{
    if(B)B.disabled=false;
    osmActualizando=false;
    // Terminada la actualización: se deja de usar la ubicación y se avisa solo con cámara
    if(liberarPermisosAndroid()&&document.body.classList.contains("on"))avisar("📍 OpenStreetMap terminado: la app ha dejado de usar la ubicación.",5000);
  }
}
// ---- Ventana «Añadir un lugar» ----
var aTimer=null,origenAnadir=null;
function aEstado(t){try{$("aest").textContent=t}catch(e){}}
function tipoSel(){return $("atipo").value}
function actTipo(){
  var pk=tipoSel()==="peak";
  $("aaltc").classList.toggle("oculto",!pk);
  if(!pk)$("aalt").value="";
}
function actCursor(){
  var c=$("acur");if(!c)return;
  var P0=pos||origenAnadir||(posGuardada()||{}).coords;
  if(!P0){c.textContent="Activa el GPS para fijar el origen del rumbo y la distancia.";$("ausar").disabled=true;return}
  var pre=(P0.accuracy?"GPS ±"+Math.round(P0.accuracy)+" m":"Origen disponible")+(pos||origenAnadir?"":" · ubicación guardada");
  textoSiCambio("acur",rumboConfiable()?"Rumbo actual "+Math.round(rumboC())+"° · "+pre:pre+". Introduce el rumbo manualmente.");
  $("ausar").disabled=!pos||!rumboConfiable();
}
function pintarLista(){
  var L=$("alista");if(!L)return;
  L.innerHTML="";
  $("aborrarmis").hidden=!(MIS.length||OSMX.length);
  if(!MIS.length&&!OSMX.length){
    L.innerHTML='<p class="nada">Todavía no has añadido ningún lugar.</p>';
  }else if(!MIS.length){
    L.innerHTML='<p class="nada">Solo hay '+OSMX.length+' lugares traídos de OpenStreetMap.</p>';
  }
  MIS.forEach(function(m,i){
    var fila=document.createElement("div");fila.className="item";
    var s=document.createElement("span");
    var P0=pos||ultimaPos,d=P0?dst(P0.latitude,P0.longitude,m.la,m.lo):null;
    s.innerHTML="<b>"+esc(m.n)+"</b><small>"+esc(TIPO_ETQ[m.pk?"peak":(m.t||"hamlet")]||"Lugar")+(d!==null?" · "+fmtKm(d):"")+"</small>";
    var b=document.createElement("button");
    b.type="button";b.title="Quitar este lugar";b.setAttribute("aria-label","Quitar "+m.n);b.textContent="🗑";
    b.onclick=function(){quitarMio(i)};
    fila.appendChild(s);fila.appendChild(b);L.appendChild(fila);
  });
}
async function quitarMio(i){
  var m=MIS[i];if(!m)return;
  var clave=claveLugarUsuario(m);
  try{
    await mutarLugares(function(datos){
      datos.mis=datos.mis.filter(function(lugar){return claveLugarUsuario(lugar)!==clave});
    });
    aEstado("Quitado: "+m.n+".");
  }catch(e){aEstado("No se pudo quitar el lugar. Comprueba el almacenamiento del navegador.")}
}
function abrirAnadir(){
  $("anadir").style.display="flex";
  $("aest").textContent="";$("aosmres").textContent="";
  actTipo();
  var P0=pos||ultimaPos;
  if(P0&&rumboConfiable())$("arumbo").value=Math.round(rumboC())%360;
  actCursor();pintarLista();
  clearInterval(aTimer);aTimer=setInterval(actCursor,800);
}
function cerrarAnadir(){
  clearInterval(aTimer);aTimer=null;
  $("anadir").style.display="none";
}
// Tabs en "Añadir": Mis lugares / Historial / Carpetas
function anadirTab(tab){
  var tabs={Mis:"panelMis",Hist:"panelHist",Carp:"panelCarp"};
  Object.keys(tabs).forEach(function(k){
    var btn=$("tab"+k),pnl=$(tabs[k]);
    if(btn)btn.setAttribute("aria-selected",k===tab);
    if(pnl)pnl.hidden=(k!==tab);
  });
  if(tab==="Hist")pintarHistorial();
  if(tab==="Carp")pintarCarpetas();
}
if($("tabMis"))$("tabMis").onclick=function(){anadirTab("Mis")};
if($("tabHist"))$("tabHist").onclick=function(){anadirTab("Hist")};
if($("tabCarp"))$("tabCarp").onclick=function(){anadirTab("Carp")};
// Renderizar historial
function pintarHistorial(){
  var L=$("hlista");if(!L)return;
  var h=historialLeer();
  L.innerHTML="";
  if(!h.length){L.innerHTML='<p class="nada">Aún no hay historial.</p>';return}
  h.forEach(function(x,i){
    var fila=document.createElement("div");fila.className="item";
    var s=document.createElement("span");
    var P0=pos||ultimaPos,d=P0?dst(P0.latitude,P0.longitude,x.la,x.lo):null;
    var fecha=new Date(x.ts).toLocaleString("es-ES",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
    s.innerHTML="<b>"+esc(x.n)+"</b><small>"+esc(TIPO_ETQ[x.pk?"peak":(x.t||"hamlet")]||"Lugar")+(d!==null?" · "+fmtKm(d):"")+" · "+fecha+"</small>";
    var b=document.createElement("button");
    b.type="button";b.title="Añadir a carpeta";b.setAttribute("aria-label","Añadir "+x.n+" a carpeta");b.textContent="📁";
    b.onclick=function(){abrirCarpetaPara(x)};
    var b2=document.createElement("button");
    b2.type="button";b2.title="Eliminar del historial";b2.setAttribute("aria-label","Eliminar "+x.n+" del historial");b2.textContent="🗑";
    b2.onclick=function(){historialBorrar(i);pintarHistorial()};
    fila.appendChild(s);fila.appendChild(b);fila.appendChild(b2);L.appendChild(fila);
  });
  if($("histLimpiar"))$("histLimpiar").onclick=function(){if(confirm("¿Borrar todo el historial?")){historialGuardar([]);pintarHistorial()}};
}
function historialBorrar(i){
  var h=historialLeer();h.splice(i,1);historialGuardar(h);
}
// Renderizar carpetas
function pintarCarpetas(){
  var L=$("clista");if(!L)return;
  var c=carpetasLeer();
  L.innerHTML="";
  var nombres=Object.keys(c).sort();
  if(!nombres.length){L.innerHTML='<p class="nada">No hay carpetas. Crea una arriba.</p>';return}
  nombres.forEach(function(nombre){
    var items=c[nombre];
    var carp=document.createElement("div");carp.className="carpeta";
    var hdr=document.createElement("div");hdr.className="carp-hdr";
    hdr.innerHTML="<b>📁 "+esc(nombre)+"</b><small>"+items.length+" lugar"+(items.length!==1?"es":"")+"</small>";
    var bDel=document.createElement("button");
    bDel.type="button";bDel.title="Eliminar carpeta";bDel.textContent="🗑";
    bDel.onclick=function(){if(confirm("¿Eliminar la carpeta «"+nombre+"»?")){carpetaEliminar(nombre);pintarCarpetas()}};
    hdr.appendChild(bDel);
    carp.appendChild(hdr);
    var ul=document.createElement("div");ul.className="carp-items";
    items.forEach(function(m){
      var fila=document.createElement("div");fila.className="item";
      var s=document.createElement("span");
      var P0=pos||ultimaPos,d=P0?dst(P0.latitude,P0.longitude,m.la,m.lo):null;
      s.innerHTML="<b>"+esc(m.n)+"</b><small>"+esc(TIPO_ETQ[m.pk?"peak":(m.t||"hamlet")]||"Lugar")+(d!==null?" · "+fmtKm(d):"")+"</small>";
      var bQ=document.createElement("button");
      bQ.type="button";bQ.title="Quitar de esta carpeta";bQ.textContent="🗑";
      bQ.onclick=function(){carpetaQuitar(nombre,m);pintarCarpetas()};
      fila.appendChild(s);fila.appendChild(bQ);ul.appendChild(fila);
    });
    carp.appendChild(ul);L.appendChild(carp);
  });
  if($("carpetaCrear"))$("carpetaCrear").onclick=function(){
    var inp=$("carpetaNueva"),nom=inp.value.trim();
    if(!nom){inp.focus();return}
    var c=carpetasLeer();
    if(c[nom]){inp.value="";inp.placeholder="Esa carpeta ya existe";return}
    c[nom]=[];carpetasGuardar(c);inp.value="";pintarCarpetas();
  };
}
// Abrir selector de carpeta para un lugar del historial
var carpetaTarget=null;
function abrirCarpetaPara(lugar){
  carpetaTarget=lugar;
  var c=carpetasLeer(),nombres=Object.keys(c).sort();
  var html='<p class="nota">Añadir <b>'+esc(lugar.n)+'</b> a:</p>';
  if(!nombres.length){html+='<p class="nada">No hay carpetas. Crea una en la pestaña Carpetas.</p>';}
  else{nombres.forEach(function(n){html+='<button class="irb" data-carp="'+esc(n)+'">📁 '+esc(n)+' ('+c[n].length+')</button>'})}
  html+='<button class="irb" id="carpNuevaRapida">➕ Carpeta nueva…</button>';
  $("aest").innerHTML=html;
  document.querySelectorAll("#aest button[data-carp]").forEach(function(b){
    b.onclick=function(){carpetaAgregar(this.dataset.carp,carpetaTarget);carpetaTarget=null;$("aest").textContent="Añadido a "+this.dataset.carp+".";pintarCarpetas()};});
  if($("carpNuevaRapida"))$("carpNuevaRapida").onclick=function(){
    var nom=prompt("Nombre de la carpeta nueva:");
    if(nom){nom=nom.trim();if(nom){carpetaAgregar(nom,carpetaTarget);carpetaTarget=null;$("aest").textContent="Carpeta «"+nom+"» creada y lugar añadido.";pintarCarpetas()}}
  };
}

$("anadirb").onclick=$("misTarjeta").onclick=abrirAnadir;
$("ayudaTarjeta").onclick=abrirAyuda;
$("anadirOrigen").onclick=async function(){
  var boton=this;
  boton.disabled=true;
  aEstado("Buscando tu ubicación…");
  try{
    var p=await pedirPos({enableHighAccuracy:true,timeout:12000,maximumAge:30000},13000);
    if(p.error){aEstado("Ubicación no disponible. Revisa los permisos del navegador.");return}
    origenAnadir=p.coords;
    guardarPosUbic(p.coords,p.timestamp);
    aEstado("Origen actualizado.");
    actCursor();
  }finally{boton.disabled=false}
};
var lugaresImportacion=[];
var tiposImportacion=new Set(["city","town","village","hamlet","isolated_dwelling"]);
function normalizarImportacion(datos){
  if(!datos||datos.formato!=="pueblos-v2"||!Array.isArray(datos.lugares)||datos.lugares.length>10000){
    throw new Error("El archivo no tiene el formato de Pueblos‑V2 o excede 10.000 lugares.");
  }
  return datos.lugares.map(function(m){
    if(!m||typeof m.n!=="string"||!m.n.trim()||m.n.trim().length>80||
      !Number.isFinite(m.la)||Math.abs(m.la)>90||!Number.isFinite(m.lo)||Math.abs(m.lo)>180){
      throw new Error("El archivo contiene un nombre o coordenadas inválidas.");
    }
    var lugar={n:m.n.trim(),la:m.la,lo:m.lo};
    if(m.pk===1){
      if(!Number.isFinite(m.e)||m.e<=0||m.e>9000)throw new Error("El archivo contiene un pico con altura inválida.");
      lugar.pk=1;lugar.e=Math.round(m.e);
    }else{
      if(!tiposImportacion.has(m.t))throw new Error("El archivo contiene un tipo de lugar desconocido.");
      lugar.t=m.t;
    }
    return lugar;
  });
}
$("exportarLugares").onclick=function(){
  var lugares=nuevosLugares([],agregados());
  if(!lugares.length){aEstado("Aún no tienes lugares para exportar.");return}
  var a=document.createElement("a");
  var url=URL.createObjectURL(new Blob([JSON.stringify({formato:"pueblos-v2",lugares:lugares},null,2)],{type:"application/json"}));
  a.href=url;
  a.download="mis-lugares-pueblos.json";
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url)},2000);
};
$("importarLugares").onclick=function(){$("archivoLugares").click()};
$("archivoLugares").onchange=async function(){
  var archivo=this.files[0];this.value="";
  if(!archivo)return;
  $("confirmarImportacion").hidden=true;
  try{
    if(archivo.size>3000000)throw new Error("El archivo supera 3 MB.");
    lugaresImportacion=normalizarImportacion(JSON.parse(await archivo.text()));
    var nuevos=nuevosLugares(agregados(),lugaresImportacion).length;
    textoSiCambio("resumenImportacion",nuevos+" lugares nuevos de "+lugaresImportacion.length+". Los duplicados se omitirán.");
    $("confirmarLugares").disabled=!nuevos;
    $("confirmarImportacion").hidden=false;
  }catch(e){aEstado("No se puede importar ese archivo. "+e.message)}
};
$("cancelarLugares").onclick=function(){lugaresImportacion=[];$("confirmarImportacion").hidden=true};
$("confirmarLugares").onclick=async function(){
  var boton=this,cuantos=0;
  boton.disabled=true;
  try{
    await mutarLugares(function(datos){
      var nuevos=nuevosLugares(datos.mis.concat(datos.osm),lugaresImportacion);
      cuantos=nuevos.length;
      datos.mis=datos.mis.concat(nuevos);
    });
    $("cancelarLugares").onclick();
    aEstado("Importados "+cuantos+" lugares.");
  }catch(e){aEstado("El almacenamiento no permitió importar los lugares.")}
  finally{boton.disabled=false}
};

// Botón Buscar (portada y barra de la cámara): abre el diálogo de búsqueda por nombre
var buscarOrigen=null,buscarModoOrigen=false,buscarAntesOrigen="";
var buscarPeticion=0;
function referenciaBuscar(){
  if(buscarModoUbic||buscarModoOrigen)return null;
  if(buscarOrigen)return buscarOrigen;
  if(document.body.classList.contains("on")&&pos)return pos;
  return null;
}
function actualizarReferencia(){
  var ref=referenciaBuscar(),especial=buscarModoUbic||buscarModoOrigen;
  $("buscarReferencia").hidden=especial;
  $("buscarTipoFila").hidden=especial;
  $("buscarIr").hidden=especial;
  $("buscarVisor").hidden=especial;
  $("buscarOrigenQuitar").hidden=!buscarOrigen;
  $("buscarOrigen").textContent=ref?(ref.nombre||"Ubicación del visor"):"Toda España";
  $("buscarT").textContent=buscarModoUbic?"Elige tu ubicación":buscarModoOrigen?"Elige el pueblo de origen":"Buscar pueblo o pico";
  $("buscarIntro").textContent=especial?"Escribe el nombre del pueblo y selecciona su centro como referencia.":ref?"Pueblos y cumbres hasta 80 km del origen.":"Busca en el catálogo o elige un origen para calcular la distancia.";
}
function abrirBuscar(){
  if(!pkBaseP)pkBaseErr=false;
  $("buscar").style.display="flex";
  $("buscarTexto").value="";
  $("buscarTipo").value=(buscarModoUbic||buscarModoOrigen)?"pueblo":"todos";
  buscarClave=null;buscarTapPend=null;buscarSel=null;
  actualizarReferencia();
  llenarBuscarLista("");
  $("buscarTexto").focus();
  if(!baseLista()){
    alTenerBase=function(){
      if($("buscar").style.display==="flex")llenarBuscarLista($("buscarTexto").value);
    };
    cargarCatalogoPueblos();
  }
  // UX1: visualViewport listener para ajustar la lista cuando se abre el teclado virtual
  if(window.visualViewport){
    window.visualViewport.addEventListener("resize",ajustarBuscarViewport);
  }
}
function cerrarBuscador(){
  buscarPeticion++;
  clearTimeout(buscarTecla);
  $("buscarLocalizar").disabled=false;
  $("buscar").style.display="none";
  buscarSel=null;
  $("buscarDetalle").hidden=true;
  // UX1: limpiar listener visualViewport
  if(window.visualViewport){
    window.visualViewport.removeEventListener("resize",ajustarBuscarViewport);
  }
}
function ajustarBuscarViewport(){
  var sel=$("buscarLista");
  if(!sel||$("buscar").style.display!=="flex")return;
  // Deja espacio para la barra de navegación y margen inferior
  var rect=sel.getBoundingClientRect();
  var maxH=window.visualViewport.height-rect.top-16;
  if(maxH>0)sel.style.maxHeight=maxH+"px";
}
async function pedirUbicacionParaBuscar(){
  var pet=++buscarPeticion;
  $("buscarLocalizar").disabled=true;
  textoSiCambio("buscarEstado","Buscando tu ubicación…");
  var p=await pedirPos({enableHighAccuracy:false,timeout:10000,maximumAge:60000},11000);
  if(pet!==buscarPeticion)return;
  $("buscarLocalizar").disabled=false;
  if(!p||p.error){
    textoSiCambio("buscarEstado","Ubicación no disponible. Puedes buscar en toda España o elegir un pueblo de origen.");
    return;
  }
  buscarOrigen={latitude:p.coords.latitude,longitude:p.coords.longitude,altitude:p.coords.altitude,nombre:"Mi ubicación",fuente:"gps"};
  guardarPosUbic(p.coords,p.timestamp);
  actualizarReferencia();
  buscarClave=null;
  llenarBuscarLista($("buscarTexto").value);
}
$("buscarLocalizar").onclick=pedirUbicacionParaBuscar;
$("buscarOrigenCambiar").onclick=function(){
  buscarAntesOrigen=$("buscarTexto").value;
  buscarModoOrigen=true;
  abrirBuscar();
};
$("buscarOrigenQuitar").onclick=function(){
  buscarOrigen=null;buscarClave=null;
  actualizarReferencia();
  llenarBuscarLista($("buscarTexto").value);
};
function volverDelOrigen(){
  buscarModoOrigen=false;
  $("buscarTipo").value="todos";
  $("buscarTexto").value=buscarAntesOrigen;
  buscarClave=null;
  actualizarReferencia();
  llenarBuscarLista(buscarAntesOrigen);
  $("buscarTexto").focus();
}
$("buscar2").onclick = abrirBuscar;
if($("buscarPortada"))$("buscarPortada").onclick = abrirBuscar;

// Diálogo de búsqueda: escribir y buscar coincidencias en pueblos y picos
var buscarSel = null; // {n, la, lo, t} del resultado seleccionado
// Modo especial: la lista sirve para elegir la ubicación cuando el GPS no deja entrar
var buscarModoUbic = false;

// Todas las localidades disponibles (base local + lista actual + añadidos)
// P solo incluye la base completa cuando ya hay GPS, así que en la búsqueda
// se usa la unión de todo para que funcione también desde la portada.
function todasLasPueblos(){
  var v=(P||[]).slice(),m={};
  v.forEach(function(p){m[p[0]+"|"+p[1].toFixed(4)+"|"+p[2].toFixed(4)]=1});
  (BD||[]).forEach(function(p){var k=p[0]+"|"+p[1].toFixed(4)+"|"+p[2].toFixed(4);if(!m[k]){m[k]=1;v.push(p)}});
  return v;
}

// Radio de búsqueda alrededor de la ubicación (km)
var BUSCAR_KM=80;

// Índice espacial de búsqueda: cuadrícula de 0,1° sobre todos los pueblos.
// Así el filtro de 80 km y el de nombre solo miran las celdas cercanas, en vez
// de recorrer las 86.000 localidades en cada pulsación.
var busGrid=null,busGridFirma=null,busGridPueblos=null;
function indiceBusqueda(){
  if(busGrid&&busGridFirma===P&&busGridBD===BD)return busGrid;
  busGridFirma=P;busGridBD=BD;
  busGridPueblos=todasLasPueblos().filter(function(p){return p[3]&&p[3]!=="peak"});
  busGrid=crearCuadricula(busGridPueblos);
  return busGrid;
}
var busGridBD=null;
function pueblosCerca(la,lo,km){
  return consultarCuadricula(indiceBusqueda(),la,lo,km/110,km/(110*Math.max(0.01,Math.cos(la*R))));
}
var pkGrid=null,pkGridDatos=null;
function indicePicos(){
  var datos=basePicosTodos();
  if(pkGridDatos!==datos){pkGridDatos=datos;pkGrid=crearCuadricula(datos)}
  return pkGrid;
}
function picosBaseCerca(la,lo,km){
  return consultarCuadricula(indicePicos(),la,lo,km/110,km/(110*Math.max(0.01,Math.cos(la*R))));
}

// Rellena la lista de resultados: solo lugares a menos de BUSCAR_KM de la ubicación.
// Con el filtro por nombre se acota mucho la lista y la búsqueda va rápida.
var buscarClave=null,buscarParametros=null;
// ¿Se ve el lugar p desde la ubicación P0? Misma comprobación que la cámara (relieve + curvatura
// de la Tierra), pero en todas las direcciones y con el relieve incluido en el móvil, así que
// es instantánea. Solo devuelve false cuando una montaña lo tapa claramente: si no hay datos
// de relieve para ese trayecto, el lugar se queda en la lista.
var visBusc={};
// Horizonte por rayos de 2,5°, la misma cuenta que el panorama que dibuja la cámara, pero
// calculado bajo demanda para cualquier dirección. Así la lista oculta justo lo que tapa la
// vista: antes se muestreaba cada 1,5 km y se colaban los pueblos tras una cresta cercana.
var horRayos={},horClave="";
function horizonteH0(P0){
  var g=elevLocal(P0.latitude,P0.longitude);
  if(g===null)return null;
  var gps=(pos&&P0===pos)?pos.altitude:null;
  // Solo se usa la altitud del GPS si claramente estoy muy por encima del suelo (avión, cumbre)
  return (typeof gps==="number"&&gps>g+150)?gps:g+2;
}
function rayoHorizonte(k,P0){
  var hc=P0.latitude.toFixed(4)+","+P0.longitude.toFixed(4)+"|"+BUSCAR_KM;
  if(hc!==horClave){horRayos={};horClave=hc}
  if(horRayos[k])return horRayos[k];
  var H0=horizonteH0(P0);
  if(H0===null)return null;
  var az=k*2.5,n=nJ(BUSCAR_KM),fila=[],m=-9,i,d,v,ang;
  for(i=0;i<n;i++){
    d=DS[i];
    v=elevLocal(P0.latitude+d*Math.cos(az*R)/111.32,P0.longitude+d*Math.sin(az*R)/(111.32*Math.cos(P0.latitude*R)));
    if(v===null)return null; // fuera del relieve incluido: no se sabe
    ang=Math.atan2(v-H0-Math.pow(d*1000,2)*CURVATURA,d*1000);
    if(ang>m)m=ang;
    fila.push(m);
  }
  horRayos[k]=fila;
  return fila;
}
function buscarVisible(P0,p){
  if(!usarRelieve||!P0||!(p.k>0.4))return true;
  if(!DEMLOC){
    // Sin el archivo de relieve solo se usa lo ya comprobado por la cámara (nunca se piden datos a la red)
    var cv=pos?cacheV[clave(p)]:undefined;
    return cv!==false;
  }
  var kc=P0.latitude.toFixed(4)+","+P0.longitude.toFixed(4)+">"+p.la.toFixed(4)+","+p.lo.toFixed(4)+(typeof p.e==="number"?"^"+Math.round(p.e):"");
  if(visBusc[kc]!==undefined)return visBusc[kc];
  if(Object.keys(visBusc).length>20000)visBusc={};
  var j=nJ(p.k)-1;
  if(j<0){visBusc[kc]=true;return true}
  if(j>=DS.length)j=DS.length-1;
  // Se interpola entre los dos rayos de 2,5° que rodean la dirección del pueblo, igual que panVis
  var f=brg(P0.latitude,P0.longitude,p.la,p.lo)/2.5,i=Math.floor(f)%144,i2=(i+1)%144,t=f-Math.floor(f);
  var A=rayoHorizonte(i,P0),B=rayoHorizonte(i2,P0),H0=horizonteH0(P0);
  if(!A||!B||H0===null){visBusc[kc]=true;return true}
  var e=(typeof p.e==="number"&&p.e>0)?p.e:elevLocal(p.la,p.lo);
  if(e===null){visBusc[kc]=true;return true}
  var D=p.k*1000,occ=A[j]*(1-t)+B[j]*t;
  // 0,004 rad de margen, el mismo que la cámara: el relieve guarda la altura máxima de cada celda de ~500 m
  var r=Math.atan2(e+10-H0-D*D*CURVATURA,D)>=occ-0.004;
  visBusc[kc]=r;
  return r;
}
// Puntaje de visibilidad (0 = totalmente visible, >0 = penalización por estar tapado o en el borde)
// Devuelve el margen angular en radianes sobre el horizonte: negativo = tapado, positivo = visible
function visibilidadPuntaje(P0,p){
  if(!usarRelieve||!P0||!(p.k>0.4))return 0;
  if(!DEMLOC)return cacheV[clave(p)]===false?1:0;
  var kc=P0.latitude.toFixed(4)+","+P0.longitude.toFixed(4)+">"+p.la.toFixed(4)+","+p.lo.toFixed(4)+(typeof p.e==="number"?"^"+Math.round(p.e):"");
  if(visBusc[kc]!==undefined)return visBusc[kc]?0:1;
  var j=nJ(p.k)-1;
  if(j<0)return 0;
  if(j>=DS.length)j=DS.length-1;
  var f=brg(P0.latitude,P0.longitude,p.la,p.lo)/2.5,i=Math.floor(f)%144,i2=(i+1)%144,t=f-Math.floor(f);
  var A=rayoHorizonte(i,P0),B=rayoHorizonte(i2,P0),H0=horizonteH0(P0);
  if(!A||!B||H0===null)return 0;
  var e=(typeof p.e==="number"&&p.e>0)?p.e:elevLocal(p.la,p.lo);
  if(e===null)return 0;
  var D=p.k*1000,occ=A[j]*(1-t)+B[j]*t;
  // Margen angular: >0 se ve, <0 tapado. Normalizamos a penalización 0..1
  var margen=Math.atan2(e+10-H0-D*D*CURVATURA,D)-(occ-0.004);
  var pen=margen>=0?0:Math.min(1,-margen/0.05); // 0.05 rad ≈ 2.8° de margen completo
  visBusc[kc]=pen===0;
  return pen;
}
var busquedasPorNombre={};
function filtrarNombres(datos,filtro,catalogo){
  if(!filtro)return datos;
  var anterior=busquedasPorNombre[catalogo];
  var candidatos=anterior&&anterior.datos===datos&&filtro.startsWith(anterior.filtro)?anterior.resultados:datos;
  var resultados=candidatos.filter(function(p){return normNombre(p[0]).includes(filtro)});
  busquedasPorNombre[catalogo]={datos:datos,filtro:filtro,resultados:resultados};
  return resultados;
}
function llenarBuscarLista(filtro){
  var sel=$("buscarLista");
  if(!sel)return;
  var tipos=document.getElementById("buscarTipo").value;
  // Al elegir el pueblo que se usará como ubicación solo interesan pueblos y
  // aldeas: los picos no sirven como posición y no se filtra por distancia.
  if(buscarModoUbic||buscarModoOrigen)tipos="pueblo";
  var f=normNombre(filtro);
  var P0=referenciaBuscar();
  // Si nada ha cambiado no se repinta. Al tocar un resultado el teclado manda
  // «compositionend» y el repintado se llevaba por delante el toque.
  var parametros=[f,tipos,buscarModoUbic||buscarModoOrigen?"ubic":"",P0?P0.latitude.toFixed(4)+","+P0.longitude.toFixed(4):""].join("|");
  var clave=[parametros,baseLista()?"1":"0",PKALL?PKALL.length:0,(usarRelieve&&!buscarModoUbic)?(DEMLOC?"R2":"R1"):"R0"].join("|");
  if(clave===buscarClave)return;
  var mismaBusqueda=parametros===buscarParametros;
  var seleccion=mismaBusqueda&&buscarSel?JSON.stringify(buscarSel):null;
  var foco=document.activeElement,referenciaFoco=mismaBusqueda&&foco&&sel.contains(foco)?foco.getAttribute("data-v"):null;
  var detalleAbierto=seleccion&&!$("buscarDetalle").hidden;
  buscarClave=clave;
  buscarParametros=parametros;
  if(!seleccion){
    $("buscarIr").disabled=true;
    $("buscarVisor").disabled=true;
    $("buscarDetalle").hidden=true;
  }
  if(!f&&!P0){
    sel.innerHTML="";buscarSel=null;
    var vacio=document.createElement("p");
    vacio.className="nada";
    vacio.textContent=buscarModoUbic||buscarModoOrigen?"Escribe el nombre del pueblo.":"Escribe un nombre para buscar en toda España.";
    sel.appendChild(vacio);
    $("buscarEstado").textContent="";
    return;
  }
  // UX3: si hay posición pero no filtro, mostrar pueblos cercanos como sugerencias
  if(!f&&P0&&!buscarModoUbic&&!buscarModoOrigen){
    sel.innerHTML="";
    buscarSel=null;
    var sugerencias=pueblosCerca(P0.latitude,P0.longitude,25).slice(0,10);
    if(sugerencias.length){
      var titulo=document.createElement("p");
      titulo.className="nada";
      titulo.textContent="Pueblos cercanos (toca para ir):";
      sel.appendChild(titulo);
      sugerencias.forEach(function(p){
        var o=document.createElement("button");
        o.type="button";
        o.className="irb";
        o.setAttribute("aria-pressed","false");
        var datos=JSON.stringify({n:p[0],la:p[1],lo:p[2],t:p[3]});
        o.setAttribute("data-v",datos);
        var km=dst(P0.latitude,P0.longitude,p[1],p[2]);
        o.textContent="● "+p[0]+" · "+(km<10?km.toFixed(1):Math.round(km))+" km";
        var tipo=document.createElement("small");
        tipo.textContent=TIPO_ETQ[p[3]]||"Localidad";
        o.appendChild(tipo);
        sel.appendChild(o);
      });
      $("buscarEstado").textContent="Escribe para buscar o toca un pueblo cercano.";
      return;
    }
  }
  sel.innerHTML="";
  buscarSel=null;
  var lista=[];
  // Pueblos: si hay ubicación, solo los del radio; si no, todos
  var candidatos;
  if(P0)candidatos=pueblosCerca(P0.latitude,P0.longitude,BUSCAR_KM);
  else {indiceBusqueda();candidatos=busGridPueblos}
  candidatos=filtrarNombres(candidatos,f,"pueblos");
  for(var i=0;i<candidatos.length;i++){
    var p=candidatos[i];
    lista.push({n:p[0],la:p[1],lo:p[2],t:p[3],k:P0?dst(P0.latitude,P0.longitude,p[1],p[2]):0});
  }
  (MIS||[]).forEach(function(p){
    if(p.pk)return;
    if(tipos==="todos"||tipos==="pueblo"){
      if(!f||normNombre(p.n).indexOf(f)>=0)lista.push({n:p.n,la:p.la,lo:p.lo,t:p.t||"hamlet",k:P0?dst(P0.latitude,P0.longitude,p.la,p.lo):0});
    }
  });
  (OSMX||[]).forEach(function(p){
    if(p.pk)return;
    if(tipos==="todos"||tipos==="pueblo"){
      if(!f||normNombre(p.n).indexOf(f)>=0)lista.push({n:p.n,la:p.la,lo:p.lo,t:p.t||"hamlet",k:P0?dst(P0.latitude,P0.longitude,p.la,p.lo):0});
    }
  });
  // Picos: los cargados + los de la base local + los añadidos a mano
  if((tipos==="todos"||tipos==="pico")&&!buscarModoUbic&&!buscarModoOrigen){
    if(f&&!PKALL&&!pkBaseP&&!pkBaseErr)cargarPicosBase().then(function(){
      if(PKALL&&$("buscar").style.display==="flex")llenarBuscarLista($("buscarTexto").value);
    });
    (PK||[]).forEach(function(p){if(p){if(!f||normNombre(p.n).indexOf(f)>=0)lista.push({n:p.n,la:p.la,lo:p.lo,t:"pico",k:P0?dst(P0.latitude,P0.longitude,p.la,p.lo):0,e:p.e});}});
    // Base local de picos de España (archivo aparte): solo los del radio
    var pkC=P0?picosBaseCerca(P0.latitude,P0.longitude,BUSCAR_KM):basePicosTodos();
    pkC=filtrarNombres(pkC,f,"picos");
    for(var pi=0;pi<pkC.length;pi++){
      var pp=pkC[pi];
      lista.push({n:pp[0],la:pp[1],lo:pp[2],t:"pico",k:P0?dst(P0.latitude,P0.longitude,pp[1],pp[2]):0,e:pp[3]});
    }
        misPicos().forEach(function(p){if(!f||normNombre(p[0]).indexOf(f)>=0)lista.push({n:p[0],la:p[1],lo:p[2],t:"pico",k:P0?dst(P0.latitude,P0.longitude,p[1],p[2]):0,e:p[3]});});
  }
  // Quitar duplicados (mismo nombre y muy cerca)
  var vistos={},limpio=[];
  lista.forEach(function(p){
    var k=normNombre(p.n)+"|"+p.la.toFixed(3)+"|"+p.lo.toFixed(3);
    if(vistos[k])return;vistos[k]=1;limpio.push(p);
  });
  lista=limpio;
  // Filtro por distancia (los picos también)
  if(P0)lista=lista.filter(function(p){return p.k<=BUSCAR_KM});
  // Penalización por visibilidad (antes de ordenar: los tapados quedan al final)
  if(P0&&usarRelieve&&document.body.classList.contains("on")&&!buscarModoUbic&&!buscarModoOrigen){
    lista.forEach(function(p){
      p.visPen=visibilidadPuntaje(P0,p);
    });
  }
  if(f)lista.forEach(function(p){
    var nombre=normNombre(p.n);
    p.orden=nombre===f?0:nombre.startsWith(f)?1:2;
  });
  // Orden: coincidencia exacta > empieza por > contiene; luego visibilidad; luego distancia
  lista.sort(function(a,b){
    var o=(a.orden||0)-(b.orden||0);
    if(o!==0)return o;
    var vp=(a.visPen||0)-(b.visPen||0);
    if(vp!==0)return vp;
    return P0?a.k-b.k:a.n.localeCompare(b.n,"es");
  });
  // En el móvil, miles de botones congelan la lista: se muestran solo los más cercanos
  var totalRes=lista.length,MAXRES=buscarModoUbic?200:40,ocultos=0,hayMas=false;
  if(P0&&usarRelieve&&document.body.classList.contains("on")&&!buscarModoUbic&&!buscarModoOrigen){
    // Relieve activado: fuera de la lista los lugares que una montaña tapa claramente (penalización 1)
    var visibles=[];
    for(var iv=0;iv<lista.length;iv++){
      if((lista[iv].visPen||0)>=1){ocultos++;continue}
      if(visibles.length>=MAXRES){hayMas=true;break}
      visibles.push(lista[iv]);
    }
    lista=visibles;totalRes=hayMas?lista.length+1:lista.length;
  }else if(lista.length>MAXRES)lista=lista.slice(0,MAXRES);
  var mostrados=0,seleccionNueva=null,focoNuevo=null;
  lista.forEach(function(p){
    // Lista en vivo: cada coincidencia es un botón (los <select> nativos no se
    // actualizan bien en el móvil mientras se escribe, sobre todo con size=5)
    var o=document.createElement("button");
    o.type="button";
    o.className="irb";
    o.setAttribute("aria-pressed","false");
    var datos=JSON.stringify({n:p.n,la:p.la,lo:p.lo,t:p.t});
    o.setAttribute("data-v",datos);
    if(datos===seleccion)seleccionNueva=o;
    if(datos===referenciaFoco)focoNuevo=o;
    var lbl=(p.t==="pico"?"▲ ":"● ")+p.n;
    if(p.k>0)lbl+=" · "+(p.k<10?p.k.toFixed(1):Math.round(p.k))+" km";
    o.textContent=lbl;
    if(!buscarModoUbic&&!buscarModoOrigen){
      var tipo=document.createElement("small");
      tipo.textContent=p.t==="pico"?"Cumbre":TIPO_ETQ[p.t]||"Localidad";
      o.appendChild(tipo);
    }
    sel.appendChild(o);
    mostrados++;
  });
  if(!mostrados){
    var e=document.createElement("p");
    e.className="nada";
    e.textContent=!baseLista()?"Cargando la base de pueblos…":f?("No hay coincidencias con «"+filtro+"»"):"Escribe un nombre para buscar";
    sel.appendChild(e);
  }
  var est=$("buscarEstado");
  if(est){
    if(buscarModoUbic||buscarModoOrigen)est.textContent=f?(mostrados+" resultado"+(mostrados!==1?"s":"")+" · toca el tuyo para entrar"):"Escribe el nombre de tu pueblo y tócalo en la lista.";
    else if(!baseLista())est.textContent="Cargando la base de pueblos… (la primera vez tarda unos segundos)";
    else if(P0){
      var relTxt=usarRelieve&&document.body.classList.contains("on")?(ocultos?" · "+ocultos+" tapado"+(ocultos!==1?"s":"")+" por montañas, no se muestran"+(DEMLOC?"":" (aún sin el relieve completo)"):(DEMLOC?" · relieve comprobado":" · cargando el relieve…")):"";
      est.textContent=(hayMas?"Los "+mostrados+" más cercanos que se ven · escribe para afinar":(!usarRelieve&&totalRes>mostrados)?"Los "+mostrados+" más cercanos de "+totalRes+" · escribe para afinar":mostrados+" resultado"+(mostrados!==1?"s":""))+" (a menos de "+BUSCAR_KM+" km)"+relTxt;
    }
    else est.textContent=(totalRes>mostrados?"Los "+mostrados+" primeros de "+totalRes+" · escribe para afinar":mostrados+" resultado"+(mostrados!==1?"s":""))+" (sin ubicación: no se filtra por distancia)";
  }
  if(seleccionNueva){
    elegirBotonBuscar(seleccionNueva);
    if(detalleAbierto)$("buscarIr").onclick();
  }else if(seleccion){
    $("buscarIr").disabled=true;
    $("buscarVisor").disabled=true;
    $("buscarDetalle").hidden=true;
  }
  if(focoNuevo)focoNuevo.focus({preventScroll:true});
  else if($("buscar").style.display==="flex"&&!$("buscar").contains(document.activeElement))$("buscarTexto").focus({preventScroll:true});

}

var buscarTecla=0;
$("buscarTexto").oninput=function(evento){
  if(evento.isComposing)return;
  clearTimeout(buscarTecla);
  buscarTecla=setTimeout(function(){llenarBuscarLista($("buscarTexto").value)},100);
};
// Algunos teclados de Android componen el texto y no siempre lanzan "input" en cada letra
// (solo compositionend: "change" o "keyup" repintarían la lista al tocar un resultado y perderían el toque)
$("buscarTexto").addEventListener("compositionend",function(){clearTimeout(buscarTecla);llenarBuscarLista(this.value)});
$("buscarTipo").onchange=function(){
  llenarBuscarLista($("buscarTexto").value);
};
// Resultados de búsqueda: lista en vivo de botones que se repuebla con cada tecla
// Si el teclado repinta la lista justo antes del toque, el botón desaparece y el
// clic se queda sin destino: el resultado se apunta ya en pointerdown/touchstart.
var buscarTapPend=null;
function buscarBotonDe(ev){
  return ev&&ev.target&&ev.target.closest?ev.target.closest("button.irb"):null;
}
function elegirBotonBuscar(b){
  if(!b)return;
  try{buscarSel=JSON.parse(b.getAttribute("data-v"))}catch(e){buscarSel=null}
  // Si el aviso de ubicación mandó aquí: el pueblo elegido pasa a ser la posición
  if(buscarModoUbic){
    if(!buscarSel)return;
    if(buscarSel.t==="pico"){$("buscarEstado").textContent="Ese es un pico: elige un pueblo.";return}
    usarPuebloComoUbic(buscarSel);
    return;
  }
  if(!buscarSel)return;
  if(buscarModoOrigen){
    buscarOrigen={latitude:buscarSel.la,longitude:buscarSel.lo,altitude:null,nombre:buscarSel.n,fuente:"manual"};
    volverDelOrigen();return;
  }
  $("buscarLista").querySelectorAll(".irb").forEach(function(item){item.setAttribute("aria-pressed",String(item===b))});
  $("buscarIr").disabled=false;
  $("buscarVisor").disabled=false;
  textoSiCambio("buscarEstado","Seleccionado: "+buscarSel.n);
  $("buscarDetalle").hidden=true;
}
function apuntarToqueBuscar(ev){
  var b=buscarBotonDe(ev);
  if(b)buscarTapPend={b:b,t:Date.now()};
}
$("buscarLista").addEventListener("pointerdown",apuntarToqueBuscar,true);
$("buscarLista").addEventListener("touchstart",apuntarToqueBuscar,{capture:true,passive:true});
$("buscarLista").onclick=function(ev){
  var p=buscarTapPend;
  var b=buscarBotonDe(ev)||(p&&Date.now()-p.t<1500?p.b:null);
  buscarTapPend=null;
  if(b)elegirBotonBuscar(b);
};
$("buscarIr").onclick=function(){
  if(!buscarSel)return;
  var ref=referenciaBuscar();
  if(!ref){
    $("buscarDetalle").textContent="Para calcular la distancia y el rumbo, elige un origen o usa el GPS.";
  }else{
    var km=dst(ref.latitude,ref.longitude,buscarSel.la,buscarSel.lo);
    var grados=brg(ref.latitude,ref.longitude,buscarSel.la,buscarSel.lo);
    $("buscarDetalle").textContent=km<0.03?buscarSel.n+" · estás en el destino":buscarSel.n+" · "+fmtKm(km)+" · "+Math.round(grados)%360+"° "+puntoCardinal(grados);
  }
  $("buscarDetalle").hidden=false;
};
$("buscarVisor").onclick=function(){
  if(!buscarSel)return;
  filtroSegunTipo(buscarSel.t);
  activarInv(buscarSel);
};
$("buscarCerrar").onclick=function(){
  if(buscarModoOrigen){volverDelOrigen();return}
  cerrarBuscador();
  if(buscarModoUbic){
    buscarModoUbic=false;
    if(ubiEspera)$("ubica").style.display="flex";
  }
};
// Salir del modo flecha
$("invSalir").onclick=function(){
  desactivarInv();
};

$("anadircam").onclick=abrirAnadir;
$("acerra").onclick=cerrarAnadir;
$("atipo").onchange=actTipo;
$("ausar").onclick=function(){
  if(!pos||!rumboConfiable()){aEstado("El visor necesita una brújula fiable para tomar el rumbo.");return}
  $("arumbo").value=Math.round(rumboC())%360;actCursor();
  aEstado("Rumbo puesto: "+Math.round(rumboC())+"°.");
};
$("osmact").onclick=function(){actualizarOSM("osmact")};
$("aosm").onclick=function(){actualizarOSM("aosm")};
// Borra SOLO lo añadido por el usuario (sus pueblos, picos y lugares de OSM).
// La base inicial de pueblos y picos, los relieves y los ajustes no se tocan.
var tBorrarMis=null;
$("aborrarmis").onclick=async function(){
  var B=this;
  var textoNormal="🗑️ Borrar todos mis datos añadidos";
  if(B.getAttribute("data-conf")!=="1"){
    if(!MIS.length&&!OSMX.length){aEstado("No has añadido ningún lugar: no hay nada que borrar.");return}
    B.setAttribute("data-conf","1");
    B.textContent="⚠️ Toca otra vez para borrar TODOS tus datos añadidos";
    clearTimeout(tBorrarMis);
    tBorrarMis=setTimeout(function(){
      B.setAttribute("data-conf","0");B.textContent=textoNormal;
    },5000);
    return;
  }
  clearTimeout(tBorrarMis);
  B.setAttribute("data-conf","0");B.textContent=textoNormal;
  B.disabled=true;
  try{
    await mutarLugares(function(datos){datos.mis=[];datos.osm=[]});
    aEstado("Se borraron los pueblos, picos y lugares añadidos.");
  }catch(e){aEstado("El almacenamiento no permitió borrar tus lugares.")}
  finally{B.disabled=false}
};
$("aadd").onclick=async function(){
  var B=this;
  if(B.disabled)return;
  var n=$("anom").value.trim(),tipo=tipoSel(),pk=tipo==="peak";
  if(!n){aEstado("Escribe un nombre.");$("anom").focus();return}
  var P0=pos||origenAnadir||(posGuardada()||{}).coords,la,lo;
  if(!P0){aEstado("Usa el GPS para indicar desde dónde mides el rumbo o abre el visor.");return}
  var az=parseFloat($("arumbo").value),km=parseFloat(String($("adist").value).replace(",","."));
  if(!isFinite(az)||az<0||az>360){aEstado("El rumbo tiene que estar entre 0 y 360 grados.");return}
  if(!isFinite(km)||km<0.05){aEstado("Introduce una distancia de al menos 50 m (0,05 km).");return}
  if(km>80){aEstado("La app solo muestra lugares hasta 80 km. Pon una distancia menor.");return}
  var q=lugarDesde(P0.latitude,P0.longitude,az,km);la=q[0];lo=q[1];
  B.disabled=true;
  var alt=parseFloat(String($("aalt").value).replace(",","."));
  if(pk){
    if(alt>9000){B.disabled=false;aEstado("La altura máxima admitida es 9.000 m.");return}
    if(!isFinite(alt)||alt<=0){
      aEstado("No has puesto altura: la busco…");
      try{var al=await altitudes([la.toFixed(5)],[lo.toFixed(5)]);if(al&&al.h&&isFinite(al.h[0])&&al.h[0]>0)alt=Math.round(al.h[0])}catch(e){}
    }
    if(!isFinite(alt)||alt<=0){B.disabled=false;aEstado("Los picos necesitan altura. Escríbela en metros o inténtalo con conexión.");return}
  }
  var m={n:n,la:+la.toFixed(6),lo:+lo.toFixed(6)};
  if(pk){m.pk=1;m.e=Math.round(alt)}else m.t=tipo;
  try{
    await mutarLugares(function(datos){
      var unicos=nuevosLugares(datos.mis,[m]);
      if(!unicos.length)throw new Error("Ese lugar ya está guardado.");
      datos.mis=datos.mis.concat(unicos);
    });
    aEstado("Añadido: "+m.n+".");
    $("anom").value="";$("aalt").value="";
    infoCam("Añadido: "+m.n);
  }catch(e){
    aEstado(e.message==="Ese lugar ya está guardado."?e.message:"No se pudo guardar. Comprueba el almacenamiento del navegador.");
  }finally{B.disabled=false}
};
var iniciando=false,iniciarTimer=null,inicioSesion=null;
// En la app Android los permisos se piden al empezar a usar la cámara/GPS,
// no al abrir la app (igual que la versión antigua). Devuelve una promesa que
// se resuelve cuando el usuario responde al diálogo de Android.
function permisosAndroidYa(){
  // En la app Android, si los permisos ya están concedidos no se vuelve a
  // mostrar el aviso de permisos de la web: ya no hace falta.
  try{return !!(window.AndroidApp&&AndroidApp.permisosConcedidos&&AndroidApp.permisosConcedidos()==="1")}catch(e){return false}
}
function pedirPermisosAndroid(){
  if(!(window.AndroidApp&&AndroidApp.pedirPermisos))return Promise.resolve(true);
  try{
    if(AndroidApp.permisosConcedidos&&AndroidApp.permisosConcedidos()==="1")return Promise.resolve(true);
  }catch(e){}
  return new Promise(function(res){
    var hecho=false;
    var fin=function(ok){
      if(hecho)return;
      hecho=true;
      if(esperaPermAndroid===fin)esperaPermAndroid=null;
      res(!!ok);
    };
    esperaPermAndroid=fin;
    try{AndroidApp.pedirPermisos()}catch(e){fin(false)}
    // Si el diálogo no responde (fabricante raro), no se bloquea la app
    setTimeout(function(){if(esperaPermAndroid===fin)fin(false)},30000);
  });
}
function liberarPermisosAndroid(){
  // Si la identificación sigue en marcha, la cámara y el GPS se están usando:
  // no se liberan hasta terminar.
  if(document.body.classList.contains("on"))return false;
  if(window.AndroidApp&&AndroidApp.liberar){try{AndroidApp.liberar()}catch(e){}}
  return true;
}
function cancelarInicio(){
  if(inicioSesion)inicioSesion.abort();
  inicioSesion=null;
  iniciando=false;
  clearTimeout(iniciarTimer);
  $("go").disabled=false;
  $("go").removeAttribute("aria-busy");
  textoSiCambio("inicioEstado","");
}
async function iniciar(){
  if(iniciando||watchId!==null||document.body.classList.contains("on"))return;
  var sesion=new AbortController();
  inicioSesion=sesion;
  iniciando=true;
  $("go").disabled=true;
  $("go").setAttribute("aria-busy","true");
  textoSiCambio("inicioEstado","Comprobando permisos y ubicación…");
  iniciarTimer=setTimeout(function(){
    textoSiCambio("inicioEstado","La ubicación está tardando. Puedes cancelar o esperar.");
  },16000);
  try{
    if(window.AndroidApp)await pedirPermisosAndroid();
    if(!sesion.signal.aborted)await iniciar2(sesion.signal);
  }catch(e){
    if(!sesion.signal.aborted)textoSiCambio("inicioError","No se pudo abrir el visor. Comprueba los permisos y vuelve a intentarlo.");
  }finally{
    if(inicioSesion===sesion){
      cancelarInicio();
      if(!document.body.classList.contains("on"))desactivarInv();
    }
  }
}
function msgSinPermisoUbic(){
  return window.AndroidApp
    ?"Sin permiso de ubicación. Ve a Ajustes de Android > Aplicaciones > ¿Qué pueblo es? > Permisos > Ubicación y permítelo (mejor «Solo al usar la app»), con la ubicación del móvil activada."
    :"Sin permiso de ubicación. Actívalo en los ajustes del navegador o del móvil y vuelve a intentarlo; si sigue bloqueado, en el aviso puedes elegir tu pueblo de la lista y entrar igualmente.";
}
function msgSinUbic(e){
  var c=e&&e.code;
  if(c===1)return msgSinPermisoUbic();
  if(c===2)return "La ubicación no está disponible ahora. Activa la ubicación/GPS del móvil, sal al exterior si estás bajo techo y vuelve a intentarlo.";
  return "No pude obtener la ubicación (tardó demasiado). Activa el GPS/ubicación del móvil, sal al exterior y vuelve a intentarlo.";
}
// ---- Aviso de «la ubicación está desactivada» ----
// Cuando el móvil tiene el GPS apagado (o el permiso bloqueado) el navegador no
// puede encenderlo: se muestra un aviso con los pasos, un botón para abrir los
// ajustes del sistema en Android y un reintento automático cada pocos segundos.
// Así, en cuanto el usuario activa la ubicación, la app se reanuda sola.
var ubiEspera=null;
var dialogos=[
  ["conf","confno"],["offlineDialog","offlineCerrar"],["ayuda","ayudaCerrar"],
  ["permisos","permno"],["buscar","buscarCerrar"],["ubica","ubicaCerrar"],
  ["guia","guiaok"],["adios","volver"],["anadir","acerra"],["masSheet","masCerrar"],
  ["perfil","perfilCerrar"],["rutas","rutasCerrar"],["copiloto","copilotoCerrar"]
];
var focoAnterior=null,dialogoActual=null,inactivos=[];
function modalActivo(){
  return dialogos.find(function(par){
    var nodo=$(par[0]);
    return !nodo.hidden&&getComputedStyle(nodo).display!=="none"&&nodo.getClientRects().length;
  });
}
function sincronizarModal(){
  var activo=modalActivo(),modal=activo?$(activo[0]):null;
  if(modal!==dialogoActual){
    inactivos.forEach(function(nodo){nodo.inert=false});
    inactivos=[];
    dialogoActual=modal;
    if(modal){
      for(var nodo=modal;nodo&&nodo!==document.body;nodo=nodo.parentElement){
        Array.from(nodo.parentElement.children).forEach(function(hermano){
          if(hermano!==nodo&&!hermano.inert&&hermano instanceof HTMLElement){
            hermano.inert=true;inactivos.push(hermano);
          }
        });
      }
    }else if(focoAnterior&&focoAnterior.getClientRects().length){
      focoAnterior.focus();focoAnterior=null;
    }
  }
  if(modal&&!modal.contains(document.activeElement))$(activo[1]).focus();
}
document.addEventListener("focusin",function(e){
  var activo=modalActivo();
  if(!activo){if(e.target instanceof HTMLElement)focoAnterior=e.target;return}
  if(!$(activo[0]).contains(e.target))$(activo[1]).focus();
});
document.addEventListener("keydown",function(e){
  var activo=modalActivo();
  if(!activo){
    if(e.key==="Escape"&&$("cal").style.display==="block")$("calcerrar").onclick();
    return;
  }
  if(e.key==="Escape"){
    e.preventDefault();$(activo[1]).click();return;
  }
  if(e.key!=="Tab")return;
  var modal=$(activo[0]);
  var controles=Array.from(modal.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], iframe"))
    .filter(function(n){return n.tabIndex>=0&&n.getClientRects().length});
  if(!controles.length)return;
  var indice=controles.indexOf(document.activeElement);
  if(activo[0]==="ayuda"&&indice>=0&&indice<controles.length-1&&!e.shiftKey)return;
  e.preventDefault();
  var siguiente=indice<0?(e.shiftKey?controles.length-1:0):(indice+(e.shiftKey?-1:1)+controles.length)%controles.length;
  controles[siguiente].focus();
},true);
var cambiosModal=new MutationObserver(sincronizarModal);
dialogos.forEach(function(par){cambiosModal.observe($(par[0]),{attributes:true,attributeFilter:["style","hidden","class"]})});
cambiosModal.observe($("buscarLista"),{childList:true});

function ubiPlataforma(){
  var ua=navigator.userAgent||"";
  if(/iPhone|iPad|iPod/i.test(ua))return "ios";
  if(/Android/i.test(ua))return "android";
  return "otro";
}
// ---- Última ubicación conocida ----
// Se guarda en el móvil para que la app pueda entrar (y actualizar la base) aunque
// el GPS o el permiso fallen después: mejor una posición de hace un rato que nada.
function guardarPosUbic(p,fecha){
  try{
    if(!p||!isFinite(p.latitude)||!isFinite(p.longitude))return;
    localStorage.setItem("ubiUltima",JSON.stringify({
      la:p.latitude,lo:p.longitude,
      al:(typeof p.altitude==="number"&&isFinite(p.altitude))?p.altitude:null,
      ac:(typeof p.accuracy==="number"&&isFinite(p.accuracy))?p.accuracy:null,
      t:fecha||Date.now()
    }));
  }catch(e){}
}
function posGuardada(){
  try{
    var o=JSON.parse(localStorage.getItem("ubiUltima")||"null");
    if(!o||!isFinite(o.la)||!isFinite(o.lo))return null;
    if(!Number.isFinite(o.t)||Date.now()-o.t>90*86400000){localStorage.removeItem("ubiUltima");return null}
    return {coords:{latitude:o.la,longitude:o.lo,accuracy:o.ac||500,altitude:o.al,altitudeAccuracy:null,heading:null,speed:null},t:o.t,guardada:true};
  }catch(e){return null}
}
$("borrarUbicacion").onclick=function(){
  try{
    localStorage.removeItem("ubiUltima");
    if(!document.body.classList.contains("on")){
      pos=null;ultimaPos=null;posElegida=null;origenAnadir=null;posFuente="";posFecha=0;
      if(buscarOrigen&&buscarOrigen.fuente!=="manual")buscarOrigen=null;
    }
    $("ubicaUltima").style.display="none";
    textoSiCambio("ubicPrivEstado","Ubicación guardada eliminada.");
  }catch(e){textoSiCambio("ubicPrivEstado","El navegador no permitió borrar la ubicación.")}
};
posGuardada();
function haceCuanto(t){
  var m=Math.round((Date.now()-t)/60000);
  if(m<60)return m+(m===1?" minuto":" minutos");
  var h=Math.round(m/60);if(h<48)return h+(h===1?" hora":" horas");
  var d=Math.round(h/24);return d+(d===1?" día":" días");
}
// ---- Estado real del permiso de ubicación ----
function estadoPermisoUbic(){
  return new Promise(function(res){
    try{
      if(!navigator.permissions||!navigator.permissions.query){res("desconocido");return}
      navigator.permissions.query({name:"geolocation"}).then(function(s){res(s.state)}).catch(function(){res("desconocido")});
    }catch(e){res("desconocido")}
  });
}
// Si el usuario cambia el permiso mientras el aviso está abierto, se reintenta solo
function vigilarPermisoUbic(){
  try{
    if(!navigator.permissions||!navigator.permissions.query)return;
    navigator.permissions.query({name:"geolocation"}).then(function(s){
      s.onchange=function(){if(ubiEspera&&!ubiEspera.hecho())ubiEspera.reintentar()};
    }).catch(function(){});
  }catch(e){}
}
function ubiPasosHTML(e,perm){
  var ios=ubiPlataforma()==="ios";
  var negado=(e&&e.code===1)||perm==="denied";
  var pasos=[];
  if(ios){
    if(negado)pasos.push("En <b>Safari</b>, toca la <b>aA</b> de la barra de direcciones > <b>Ajustes del sitio web</b> > <b>Ubicación</b> > <b>Permitir</b>.");
    pasos.push("Abre <b>Ajustes</b> > <b>Privacidad y seguridad</b> > <b>Localización</b> y actívala.");
    pasos.push("Comprueba que esta web tiene la ubicación en «Al usar la app» y con «Ubicación precisa».");
    pasos.push("Si sigue sin responder, pulsa <b>«Elegir mi pueblo en la lista»</b> y entra igualmente.");
  }else{
    if(negado){
      pasos.push("Pulsa <b>«Permitir ubicación y cámara»</b>: Android te lo vuelve a pedir sin salir de la app.");
      pasos.push("Si Android ya no muestra el aviso, en <b>Ajustes</b> > <b>Aplicaciones</b> > <b>¿Qué pueblo es?</b> > <b>Permisos</b> > <b>Ubicación</b> > <b>Permitir</b> (y lo mismo en <b>Cámara</b>).");
      pasos.push("Si el bloqueo está en el navegador: abre <b>Chrome</b> > <b>⋮</b> > <b>Ajustes</b> > <b>Configuración de sitios</b> > <b>Ubicación</b> > <b>pueblos.marinweb.org</b> > <b>Permitir</b>.");
    }else{
      pasos.push("Abre <b>Ajustes</b> > <b>Ubicación</b> y actívala (en algunos móviles: <b>Google</b> > <b>Ubicación</b>).");
    }
    pasos.push("Después vuelve aquí y pulsa «Ya he dado el permiso: recargar» (o «Reintentar ahora»).");
    pasos.push("Si nada de eso funciona, pulsa <b>«Elegir mi pueblo en la lista»</b>: entras igualmente con una ubicación aproximada.");
  }
  return "<li>"+pasos.join("</li><li>")+"</li>";
}
function mostrarAvisoUbicacion(e){
  var pv=posGuardada(),bU=$("ubicaUltima");
  if(bU){
    if(pv){bU.style.display="block";bU.textContent="📍 Usar la última ubicación (de hace "+haceCuanto(pv.t)+")"}
    else bU.style.display="none";
  }
  estadoPermisoUbic().then(function(perm){
    var bloqueado=(e&&e.code===1)||perm==="denied";
    if(bloqueado){
      $("ubicaT").textContent="Falta el permiso de ubicación";
      $("ubicaIntro").textContent="El móvil tiene bloqueado el permiso de ubicación para esta app, así que ya no vuelve a preguntarlo. Se concede en los ajustes; la app sigue sola en cuanto lo hagas.";
    }else if(e&&e.code===2){
      $("ubicaT").textContent="La ubicación del móvil está apagada";
      $("ubicaIntro").textContent="El permiso está bien, pero el móvil no da la posición porque la ubicación (GPS) está apagada.";
    }else{
      $("ubicaT").textContent="No llega señal de ubicación";
      $("ubicaIntro").textContent="El permiso está concedido, pero el móvil aún no ha dado la posición: sin cobertura, bajo techo o el GPS calentando.";
    }
    $("ubicaPasos").innerHTML=ubiPasosHTML(e,perm);
    $("ubicaAjustes").style.display=(ubiPlataforma()==="android")?"block":"none";
  });
}
function esperarUbicacion(e){
  if(ubiEspera)return ubiEspera.p;
  mostrarAvisoUbicacion(e);
  $("ubicaEstado").textContent="Buscando la ubicación…";
  $("ubica").style.display="flex";
  try{$("ubicaReintentar").focus()}catch(err){}
  vigilarPermisoUbic();
  var obj={};
  obj.p=new Promise(function(res){
    var hecho=false,timer=null,ciclo=null,consultando=false,intentos=0,inicio=Date.now();
    var fin=function(v){
      if(hecho)return;
      hecho=true;clearTimeout(timer);
      document.removeEventListener("visibilitychange",despertar);
      $("ubica").style.display="none";
      $("ubicaEstado").textContent="";
      ubiEspera=null;
      res(v);
    };
    var despertar=function(){
      if(hecho)return;
      if(document.visibilityState==="visible"){clearTimeout(timer);ciclo()}
    };
    ciclo=function(){
      if(hecho||consultando)return;
      if(intentos>=20||Date.now()-inicio>60000){fin({error:{code:3,message:"tiempo agotado"}});return}
      consultando=true;intentos++;
      $("ubicaEstado").textContent="Buscando la ubicación… (intento "+intentos+"/20)";
      pedirPos({enableHighAccuracy:true,timeout:11000,maximumAge:0},12000).then(function(p){
        consultando=false;
        if(hecho)return;
        if(p&&!p.error){fin(p);return}
        var err=(p&&p.error)||{code:2};
        estadoPermisoUbic().then(function(perm){
          if(hecho)return;
          mostrarAvisoUbicacion(err);
          if(err.code===1||perm==="denied")$("ubicaEstado").textContent="El permiso sigue bloqueado. Concédelo en los ajustes y pulsa «Ya he dado el permiso: recargar».";
          else if(err.code===2)$("ubicaEstado").textContent="La ubicación del móvil está apagada. Actívala y espera unos segundos…";
          else $("ubicaEstado").textContent="Todavía sin señal. Sal al exterior o espera unos segundos…";
        });
        timer=setTimeout(ciclo,3000);
      });
    };
    obj.reintentar=function(){if(hecho)return;clearTimeout(timer);ciclo()};
    obj.fin=fin;
    obj.hecho=function(){return hecho};
    document.addEventListener("visibilitychange",despertar);
    ciclo();
  });
  ubiEspera=obj;
  return obj.p;
}
$("ubicaReintentar").onclick=function(){if(ubiEspera)ubiEspera.reintentar()};
$("ubicaCerrar").onclick=function(){if(ubiEspera)ubiEspera.fin(null)};
// Recargar vuelve a pedir el permiso en cuanto el navegador ya lo tiene concedido
$("ubicaRecargar").onclick=function(){try{location.reload()}catch(e){}};
// Salida de emergencia: entrar con la última posición guardada (con aviso luego)
$("ubicaUltima").onclick=function(){var pv=posGuardada();if(pv&&ubiEspera)ubiEspera.fin(pv)};
// Salida garantizada: elegir el pueblo en la lista y usar su centro como ubicación.
// Sirve cuando el permiso del sitio quedó bloqueado y el móvil ya no lo vuelve a pedir.
$("ubicaPueblo").onclick=function(){
  buscarModoUbic=true;
  $("ubica").style.display="none";
  abrirBuscar();
};
function usarPuebloComoUbic(o){
  var la=+o.la,lo=+o.lo;
  if(!isFinite(la)||!isFinite(lo))return;
  var c={latitude:la,longitude:lo,accuracy:3000,altitude:null,altitudeAccuracy:null,heading:null,speed:null};
  pos=c;ultimaPos=c;posT=Date.now();
  buscarModoUbic=false;buscarSel=null;buscarClave=null;buscarTapPend=null;
  $("buscar").style.display="none";$("buscarTexto").value="";
  var r={coords:c,t:Date.now(),aproximada:true,nombre:o.n};
  posElegida=r;
  avisar("📍 Ubicación aproximada: "+o.n+". El relieve y las distancias se calculan desde el centro del pueblo.",7000);
  if(ubiEspera){ubiEspera.fin(r);return}
  // Si no había un aviso esperando (se abrió la búsqueda por otro camino), se entra
  // igualmente: el pueblo elegido es una salida garantizada, no hace falta el GPS.
  if(document.body.classList.contains("on")){$("msg").textContent="Ubicación aproximada: "+o.n+".";return}
  $("msg").textContent="Entrando con la ubicación aproximada de "+o.n+"…";
  iniciar();
}
$("ubicaAjustes").onclick=function(){
  // En la app Android (desde la 1.6.2) el permiso se pide otra vez aquí mismo,
  // sin salir a los ajustes: Android muestra su diálogo y la app sigue sola.
  if(window.AndroidApp&&AndroidApp.pedirPermisos){
    $("ubicaEstado").textContent="Pidiendo el permiso al móvil…";
    try{AndroidApp.pedirPermisos();return}catch(e){}
  }
  // Chrome no deja abrir Ajustes desde un enlace web: solo lanza actividades
  // marcadas como navegables. La app Android 1.6.1 trae una actividad propia
  // (esquema pueblos://ajustes) que sí abre los permisos; en versiones viejas
  // el intent no se resuelve y se explican los pasos a mano.
  $("ubicaEstado").textContent="Abriendo los ajustes del móvil…";
  var url="intent://ajustes#Intent;scheme=pueblos;package=io.github.laotra18630cmd.pueblos;end";
  try{location.href=url}catch(err){}
  setTimeout(function(){
    if(document.visibilityState!=="visible")return;
    $("ubicaEstado").textContent="Si no se han abierto: Ajustes > Aplicaciones > ¿Qué pueblo es? > Permisos > Ubicación > Permitir (o Ajustes > Ubicación).";
  },2500);
};
// ---- App Android desde la 1.6.2 (WebView propio) ----
// La app concede ubicación y cámara a la web y puede volver a pedir sus permisos
// sin salir a los ajustes. Al concederlos, se reintenta sola.
var esperaPermAndroid=null;
// El puente nativo llama a esta función al responder el diálogo de Android.
window.__permisosAndroid=function(ok){
  try{
    var concedidos=(ok===true||ok===false)?ok:true;
    if(esperaPermAndroid)esperaPermAndroid(concedidos);
    if(concedidos&&ubiEspera&&!ubiEspera.hecho())ubiEspera.reintentar();
    if(concedidos&&document.body.classList.contains("on")&&!stream&&camErr)camara();
  }catch(e){}
};
if(window.AndroidApp){
  try{
    var bAjustes=$("ubicaAjustes");
    if(bAjustes)bAjustes.textContent="Permitir ubicación y cámara";
  }catch(e){}
}
async function iniciar2(signal){
  $("msg").textContent="Comprobando permisos…";
  // La petición de permiso de brújula es exclusiva de iOS/Safari. Chrome para
  // Android ya trae esa función y puede devolver "denied" si se llama fuera de
  // un gesto, así que solo se usa en iPhone/iPad (v58).
  var esIOS=false;
  try{
    esIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  }catch(e){}
  try{
    if(esIOS&&typeof DeviceOrientationEvent!=="undefined"&&typeof DeviceOrientationEvent.requestPermission==="function"){
      var s=await DeviceOrientationEvent.requestPermission();
      if(signal.aborted)return;
      if(s!=="granted")textoSiCambio("inicioEstado","Sin permiso de brújula. Puedes usar el catálogo o abrir el visor sin identificación.");
    }
  }catch(e){textoSiCambio("inicioEstado","Sin acceso a brújula en este navegador.");}
  if(signal.aborted)return;
  if(!navigator.geolocation&&!posElegida){textoSiCambio("inicioError","Ubicación no disponible. Elige un origen en Buscar un lugar.");return}
  $("msg").textContent="Obteniendo tu ubicación… (acepta el permiso si te lo pide)";
  // Varios intentos: rápido (red/caché) → alta precisión → watchPosition → permisivo
  var intentos=[
    {opts:{enableHighAccuracy:false,timeout:10000,maximumAge:300000},ms:11000,txt:"Obteniendo tu ubicación…"},
    {opts:{enableHighAccuracy:true,timeout:15000,maximumAge:60000},ms:16000,txt:"Afinando la ubicación (GPS)…"},
    {watch:1,opts:{enableHighAccuracy:false,timeout:15000,maximumAge:300000},ms:16000,txt:"Buscando ubicación…"},
    {opts:{enableHighAccuracy:true,timeout:20000,maximumAge:0},ms:21000,txt:"Intentando de nuevo con GPS…"}
  ];
  function posDesdeAndroid(){
    try{
      if(!window.AndroidApp||!AndroidApp.ubicacion)return null;
      var s=AndroidApp.ubicacion(); if(!s)return null;
      var k=s.split(","); var la=+k[0],lo=+k[1],ac=+k[2],al=+k[3];
      if(!isFinite(la)||!isFinite(lo)||Math.abs(la)>90||Math.abs(lo)>180)return null;
      if(la===0&&lo===0)return null;
      return {coords:{latitude:la,longitude:lo,accuracy:isFinite(ac)?ac:200,altitude:isFinite(al)?al:null,altitudeAccuracy:null,heading:null,speed:null},guardada:true};
    }catch(e){return null}
  }
  var p0=null,aproximada=false;
  // Elegir el pueblo en la lista es una salida garantizada: se usa esa posición y
  // no se vuelve a pedir el GPS, que puede seguir bloqueado.
  if(posElegida&&Date.now()-posElegida.t<120000){
    aproximada=true;p0=posElegida;posElegida=null;
    $("msg").textContent="Entrando con la ubicación aproximada de "+(p0.nombre||"tu pueblo")+"…";
  }
  // En la app Android, prueba primero la última ubicación conocida del sistema
  if(!aproximada&&window.AndroidApp){ p0=posDesdeAndroid(); }
  for(var i=0;!aproximada&&(!p0||p0.error)&&i<intentos.length;i++){
    $("msg").textContent=intentos[i].txt+" (acepta el permiso si te lo pide)";
    p0=intentos[i].watch?await pedirPosWatch(intentos[i].opts,intentos[i].ms,signal):await pedirPos(intentos[i].opts,intentos[i].ms,signal);
    if(signal.aborted)return;
    if(p0&&!p0.error)break;
    if(p0&&p0.error&&p0.error.code===1)break;
    // reintento con ubicación del sistema en Android
    if(window.AndroidApp){ var pa=posDesdeAndroid(); if(pa){p0=pa;break} }
  }
  if(!aproximada&&window.AndroidApp&&(!p0||p0.error)){ var pa2=posDesdeAndroid(); if(pa2)p0=pa2; }
  if(!p0||p0.error){
    $("msg").textContent=msgSinUbic(p0&&p0.error);
    // No se abandona: se abre el aviso de ubicación y se reanuda en cuanto llegue
    clearTimeout(iniciarTimer);
    var pu=await esperarUbicacion(p0&&p0.error);
    if(signal.aborted)return;
    if(!pu||pu.error){$("msg").textContent=msgSinUbic(pu&&pu.error);return}
    p0=pu;
    if(p0.aproximada)aproximada=true;
  }
  (function(p){
    if(signal.aborted)return;
    pos=p.coords;ultimaPos=pos;posT=Date.now();
    posFecha=p.timestamp||p.t||posT;
    posAprox=aproximada||Boolean(p.guardada);
    posFuente=aproximada?"manual":p.guardada?"guardada":"gps";
    if(posFuente==="gps")guardarPosUbic(pos,posFecha);
    migrarDecl();$("go").style.display="none";$("msg").textContent="Ubicación obtenida.";
    // Al iniciar la localización, la corrección con el horizonte y el afinar sola
    // arrancan siempre desde cero (ya no dependen de ajustes opcionales).
    hzAuto=true;hzOff=0;hzPrev=null;
    cargarCatalogoPueblos().then(function(){if(pos)masPueblos()});
    document.body.classList.add("on");camara();pantallaEncendida(true);consejosPrimeraVez();actualizarConteos();
    // Si el usuario pidió una búsqueda direccional antes de tener GPS, se activa ahora
    if(invPendiente&&invDest){
      invPendiente=false;
      filtroSegunTipo(invDest.t);
      document.body.classList.add("buscando");
      invActivo=true;
      pintarInv();
    }
    // Sigue tu posición y recarga los pueblos al alejarte 30 km de la última descarga
    if(navigator.geolocation)watchId=navigator.geolocation.watchPosition(function(q){
      if(!document.body.classList.contains("on"))return;
      pos=q.coords;ultimaPos=pos;posT=Date.now();posFecha=q.timestamp||posT;
      posFuente="gps";posAprox=false;
      guardarPosUbic(pos,posFecha);migrarDecl();actualizarMarcha(q.coords);calAndar(q.coords);
      clearTimeout(gpsVence);
      gpsVence=setTimeout(pintar,30100);
      pintar();
      if(!ultimo||dst(pos.latitude,pos.longitude,ultimo.la,ultimo.lo)>30)masPueblos();
      if(verPicos)cargarPicos();
    },function(e){
      // Con una posición elegida a mano el GPS puede seguir bloqueado: no se avisa
      // en bucle de algo que el usuario ya sabe y que no impide usar la app.
      if(posAprox&&(!e||e.code===1))return;
      if(posFuente==="gps"){posFuente="guardada";pintar()}
      // Antes se ignoraba: ahora se avisa (como mucho cada 20 s) para que no se use una posición vieja sin saberlo
      if(Date.now()-gpsAvT<20000)return;gpsAvT=Date.now();
      avisar(e.code===1?"📍 Se ha retirado el permiso de ubicación: los resultados no se actualizarán.":"📍 Señal GPS perdida: uso la última posición conocida.",6000);
    },{enableHighAccuracy:true,maximumAge:5000});
    oriT0=Date.now();pintar();setTimeout(pintar,4500);
    window.addEventListener("deviceorientationabsolute",onOri,true);
    window.addEventListener("deviceorientation",onOri,true);
  })(p0);
}
var gpsAvT=0,gpsVence=0;
// Los permisos solo se solicitan desde una acción explícita.
function iniciarConAviso(){
  if(iniciando||watchId!==null)return;
  textoSiCambio("inicioError","");
  var visto=false;try{visto=localStorage.getItem("permisosVistos")==="1"}catch(e){}
  if(visto||permisosAndroidYa()){iniciar();return}
  $("permisos").style.display="flex";
  $("permok").focus();
}
$("go").onclick=iniciarConAviso;
$("cancelarInicio").onclick=function(){
  if(ubiEspera)ubiEspera.fin(null);
  cancelarInicio();
  desactivarInv();
  $("go").focus();
};
$("permok").onclick=function(){
  $("permisos").style.display="none";
  try{localStorage.setItem("permisosVistos","1")}catch(e){}
  iniciar();
};
$("permno").onclick=function(){
  $("permisos").style.display="none";
  desactivarInv();
  $("go").focus();
};
// ---- Añadir a la pantalla de inicio ----
// Ningún navegador crea el icono solo: en Android se ofrece el diálogo nativo
// con un toque y en iPhone se explican los tres pasos de Safari.
var a2hsEv=null,a2hsT=0,a2hsVisto=false;
try{a2hsVisto=localStorage.getItem("a2hs")==="1"}catch(e){}
function a2hsEsIOS(){
  return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
}
function a2hsInstalada(){
  try{
    if(window.AndroidApp||navigator.standalone===true)return true;
    if(window.matchMedia&&matchMedia("(display-mode: standalone)").matches)return true;
  }catch(e){}
  return false;
}
function a2hsOcultar(){
  var c=$("a2hs");if(!c)return;
  c.className="";c.setAttribute("aria-hidden","true");
}
function a2hsMarcar(){
  a2hsVisto=true;try{localStorage.setItem("a2hs","1")}catch(e){}
}
function a2hsAbrir(forzar){
  a2hsT=0;
  if(a2hsInstalada())return;
  var ios=a2hsEsIOS(),nat=!!a2hsEv;
  // El aviso automático solo sale si hay algo que ofrecer; el botón de la
  // portada puede mostrar las instrucciones del menú en cualquier navegador.
  if(!ios&&!nat&&!forzar)return;
  if(!forzar&&!document.body.classList.contains("on"))return;
  var c=$("a2hs");if(!c)return;
  if(!forzar)a2hsMarcar(); // una sola vez: aunque no se toque nada, no vuelve a salir
  $("a2hsPasos").hidden=!ios;
  $("a2hsMenu").hidden=ios||nat;
  $("a2hsP").hidden=ios;
  $("a2hsOk").hidden=!(nat&&!ios);
  $("a2hsNo").textContent=(nat&&!ios)?"Ahora no":"Entendido";
  c.className="v";c.setAttribute("aria-hidden","false");
}
function a2hsTrasIdentificar(){
  if(a2hsVisto||a2hsT||a2hsInstalada())return;
  if(!a2hsEsIOS()&&!a2hsEv)return;
  // Unos segundos de margen para no tapar la primera identificación
  a2hsT=setTimeout(function(){a2hsAbrir(false)},6000);
}
function a2hsPedir(){
  var e=a2hsEv;
  a2hsEv=null;
  if(!e){a2hsAbrir(true);return} // ya no hay diálogo nativo: se explican los pasos
  try{
    e.prompt();
    if(e.userChoice)e.userChoice.then(function(){a2hsOcultar()},function(){a2hsOcultar()});
    else a2hsOcultar();
  }catch(x){a2hsOcultar()}
}
function a2hsBoton(){
  var b=$("a2hsBtn");if(!b)return;
  b.hidden=a2hsInstalada();
}
window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();a2hsEv=e;a2hsBoton()});
window.addEventListener("appinstalled",function(){a2hsMarcar();a2hsOcultar();a2hsBoton()});
$("a2hsX").onclick=function(){a2hsOcultar()};
$("a2hsNo").onclick=function(){a2hsOcultar()};
$("a2hsOk").onclick=a2hsPedir;
$("a2hsBtn").onclick=function(){
  if(!a2hsEv){a2hsAbrir(true);return}
  a2hsPedir();
};
a2hsBoton();
// ---- Aviso de «pon el móvil en vertical» ----
// Se decide por la orientación real del aparato (screen.orientation), no por el
// tamaño de la ventana: al abrir el teclado la ventana se queda más ancha que
// alta y el aviso se ponía encima del buscador e impedía escribir (v53).
function apaisado(){
  try{
    var o=screen.orientation;
    if(o&&o.type)return o.type.indexOf("landscape")===0;
    if(typeof window.orientation==="number")return Math.abs(window.orientation%180)===90;
    if(o&&typeof o.angle==="number")return Math.abs(o.angle%180)===90;
  }catch(e){}
  return innerWidth>innerHeight;
}
function marcarGiro(){
  try{document.body.classList.toggle("apaisado",apaisado())}catch(e){}
}
window.addEventListener("resize",marcarGiro);
window.addEventListener("orientationchange",marcarGiro);
try{if(screen.orientation&&screen.orientation.addEventListener)screen.orientation.addEventListener("change",marcarGiro)}catch(e){}
marcarGiro();
// Muestra el número de versión en la portada para saber qué web se está usando
function mostrarVersion(){
  var v="??";try{
    var s=document.scripts;for(var i=0;i<s.length;i++){
      var src=s[i].src||"";var m=src.match(/app\.js\?v=([^&"']+)/);
      if(m){v="web "+m[1];break}
    }
  }catch(e){}
  var el=$("versionWeb");if(el)el.textContent=v;
}
mostrarVersion();
// Comprueba si hay versión nueva comparando con el Service Worker
function comprobarVersionNueva(){
  if(!("serviceWorker" in navigator))return;
  navigator.serviceWorker.getRegistration().then(function(reg){
    if(!reg)return;
    // Leer versión actual del script
    var actual=null;
    var scripts=document.scripts;
    for(var i=0;i<scripts.length;i++){
      var m=scripts[i].src.match(/app\.js\?v=([^&"']+)/);
      if(m){actual="v"+m[1];break}
    }
    if(!actual)return;
    // Pedir al SW su versión (via mensaje)
    var channel=new MessageChannel();
    channel.port1.onmessage=function(e){
      var swVer=e.data?.version;
      if(swVer&&swVer!==actual){
        // Hay versión nueva en el SW
        var badge=$("versionBadge"),txt=$("versionBadgeText"),btn=$("versionRefresh");
        if(badge&&txt){
          txt.textContent="Nueva versión: "+swVer+" (tienes "+actual+")";
          badge.hidden=false;
          if(btn)btn.onclick=function(){reg.update();location.reload(true)};
        }
      }
    };
    reg.active?.postMessage({type:"getVersion"},[channel.port2]);
  }).catch(function(){});
}
// Ejecutar comprobación tras cargar
if("requestIdleCallback" in window)requestIdleCallback(comprobarVersionNueva,{timeout:3000});
else setTimeout(comprobarVersionNueva,3000);

// ---- Arranque de la interfaz ----
(function arrancarUI(){
  // El motor ha arrancado: se quita el vigilante de "no se pudo cargar"
  window.__motorListo = true;
  var f=document.getElementById("__falla");
  if(f)f.remove();
  // Nunca debe quedarse bloqueada la portada
  var g=$("go");
  if(g){
    g.disabled=false;
    g.setAttribute("aria-busy","false");
    g.style.opacity="";
  }
  // Decoración navideña: gorro hasta 31/12, "Feliz 2027" del 1 al 6/1
  (function navidad(){
    var hoy=new Date(),a=hoy.getFullYear(),d=hoy.getDate(),m=hoy.getMonth()+1;
    var gorro=$("navidadGorro"),msg=$("navidadMensaje");
    if(!gorro||!msg)return;
    gorro.hidden=true;msg.hidden=true;
    if(a===2026&&m===12){
      gorro.hidden=false;
      msg.hidden=true;
    }else if(a===2027&&m===1&&d>=1&&d<=6){
      gorro.hidden=true;
      msg.textContent="¡Feliz 2027!";
      msg.hidden=false;
    }
  })();
  // Leer destino compartido antes de iniciar el catálogo
  prepararDestinoCompartido();
  // En la primera apertura se muestra la guía de uso una sola vez
  actualizarConteos();
  if("requestIdleCallback" in window)requestIdleCallback(cargarCatalogoPueblos,{timeout:2500});
  else setTimeout(cargarCatalogoPueblos,1000);
})();
// ---- Preparar el dispositivo para una salida sin conexión ----
var offlineEnCurso=false;
async function actualizarOffline(){
  if(offlineEnCurso)return;
  try{
    if(!window.caches)throw new Error("sin caché");
    var cache=await caches.open(nombreCacheDatos),total=0;
    for(var archivo of clavesDatos){if(await cache.match(urlDatos(archivo)))total++}
    $("offlineProgreso").value=total;
    $("offlineDescargar").disabled=total===clavesDatos.length;
    textoSiCambio("offlineEstado",total===clavesDatos.length?"Catálogos y relieve guardados en este dispositivo.":total+" de "+clavesDatos.length+" archivos guardados.");
  }catch(e){
    $("offlineDescargar").disabled=true;
    textoSiCambio("offlineEstado","Este navegador no permite guardar los archivos. Prueba en un navegador compatible con HTTPS.");
  }
}
function abrirOffline(){
  $("offlineDialog").hidden=false;
  $("offlineCerrar").focus();
  actualizarOffline();
}
$("offlinePortada").onclick=$("offlineTarjeta").onclick=abrirOffline;
$("offlineVisor").onclick=function(){cerrarMas();abrirOffline()};
$("offlineCerrar").onclick=function(){$("offlineDialog").hidden=true};
$("offlineDescargar").onclick=async function(){
  if(offlineEnCurso)return;
  offlineEnCurso=true;
  var boton=this;
  boton.disabled=true;
  try{
    var cache=await caches.open(nombreCacheDatos),total=0;
    for(var archivo of clavesDatos){
      var url=urlDatos(archivo);
      textoSiCambio("offlineEstado","Guardando "+["las localidades","las cumbres","el relieve"][total]+"…");
      if(!await cache.match(url)){
        await fetchT(url,null,90000,async function(r){if(!await cache.match(url))await cache.put(url,r)});
      }
      $("offlineProgreso").value=++total;
    }
  }catch(e){
    offlineEnCurso=false;
    boton.disabled=false;
    textoSiCambio("offlineEstado","La descarga se interrumpió. Puedes continuar cuando vuelva la conexión o haya espacio libre.");
    return;
  }
  offlineEnCurso=false;
  cargarCatalogoPueblos();
  actualizarOffline();
};
if("serviceWorker" in navigator&&location.protocol!=="file:"&&!window.AndroidApp){
  window.addEventListener("load",function(){
    navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).catch(function(){});
  });
}
window.recargarCalibracion = recargarCalibracion;
})();
