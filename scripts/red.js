/* Plazo único para recibir cabeceras y leer el cuerpo de la respuesta. */
async function fetchT(url, opciones, plazo, leer) {
    const control = typeof AbortController !== "undefined" ? new AbortController() : null;
    const temporizador = control ? setTimeout(() => control.abort(), plazo || 15000) : 0;
    try {
        const respuesta = await fetch(url, Object.assign({}, opciones, control ? { signal: control.signal } : {}));
        if (!respuesta.ok) throw new Error("HTTP " + respuesta.status);
        return await leer(respuesta);
    } finally {
        clearTimeout(temporizador);
    }
}
