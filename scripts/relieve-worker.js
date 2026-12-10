importScripts("relieve.js?v=72");

self.onmessage = async ({ data }) => {
    try {
        const relieve = await decodificarRelieve(data);
        self.postMessage({ relieve }, relieve.b.map((bloque) => bloque.d.buffer));
    } catch (error) {
        self.postMessage({ error: error.message });
    }
};
