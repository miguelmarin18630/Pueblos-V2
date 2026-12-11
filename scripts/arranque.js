/* Vigilante de arranque: comprueba que el motor (app.js) se carga y ejecuta correctamente.
   Si no está listo en 9 s, muestra un aviso con botón de recarga. */
window.__motorListo = false;
window.__motorCargado = false;
window.__errorMotor = [];
window.addEventListener('error', function (e) {
  window.__errorMotor.push((e.message || '') + ' @ ' + (e.filename || '') + ':' + (e.lineno || ''));
});
window.addEventListener('unhandledrejection', function (e) {
  window.__errorMotor.push('promesa: ' + ((e.reason && e.reason.message) || e.reason));
});
function __comprobarMotor() {
  if (window.__motorListo) return;
  var aviso = document.getElementById('__falla');
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.id = '__falla';
    aviso.setAttribute('role', 'alert');
    document.body.appendChild(aviso);
  }
  var titulo = document.createElement('strong');
  titulo.textContent = window.__motorCargado ? 'El visor encontró un problema.' : 'No se pudo cargar el visor.';
  var detalle = document.createElement('small');
  detalle.textContent = window.__errorMotor[0] || 'Comprueba la conexión e inténtalo otra vez.';
  var boton = document.createElement('button');
  boton.type = 'button';
  boton.textContent = 'Recargar';
  boton.onclick = function () { location.reload(); };
  aviso.replaceChildren(titulo, detalle, boton);
}
setTimeout(__comprobarMotor, 9000);