// ============================================================
// ESTADO COMPARTIDO DEL JUEGO
// ============================================================

/**
 * Estado global del juego, compartido entre todos los módulos.
 * @type {Object}
 */
export const estadoJuego = {
    pantalla: 'inicio',
    modo: '1j',
    limiteBajas: 5,
    bajas: { jugador: 0, enemigo: 0, jugador2: 0 },
    bajasEquipos: { azul: 0, rojo: 0 },
    killFeed: [],
    bannerTactico: null,
    rachaP1: { cantidad: 0, tiempoRestante: 0 },
    puntoPartidaAnunciado: {}
};