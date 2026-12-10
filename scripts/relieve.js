/* Formato de data/relieve.bin, compartido por el visor y su trabajador. */
async function decodificarRelieve(buffer) {
    const flujo = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("deflate"));
    const bytes = await new Response(flujo).arrayBuffer();
    const largo = new DataView(bytes).getUint32(0, true);
    const cabecera = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, largo)));
    const inicio = 4 + largo;
    const total = cabecera.b.reduce((cantidad, bloque) => cantidad + bloque.r * bloque.c, 0);

    if (total * 2 + inicio !== bytes.byteLength || !(cabecera.s > 0)) throw new Error("Relieve incompleto");
    const bajos = new Uint8Array(bytes, inicio, total);
    const altos = new Uint8Array(bytes, inicio + total, total);
    let offset = 0;
    const bloques = cabecera.b.map((bloque) => {
        const datos = new Int16Array(bloque.r * bloque.c);
        for (let fila = 0; fila < bloque.r; fila++) {
            let altura = 0;
            const filaBase = fila * bloque.c;
            for (let columna = 0; columna < bloque.c; columna++) {
                const indice = filaBase + columna;
                altura = (altura + ((altos[offset + indice] << 8) | bajos[offset + indice])) << 16 >> 16;
                datos[indice] = altura;
            }
        }
        offset += datos.length;
        return { ...bloque, d: datos };
    });
    return { s: cabecera.s, b: bloques };
}
