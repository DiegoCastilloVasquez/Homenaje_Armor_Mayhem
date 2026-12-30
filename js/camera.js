// ============================================================
// CLASE CÁMARA (con zoom adaptativo para celulares y reserva táctil)
// ============================================================
import { MAPA_ANCHO, MAPA_ALTO, MARGEN_BORDE_CAMARA } from './constants.js?v=8.0';

export class Camara {
    constructor() {
        this.x = 0;
        this.y = 0;
        this.zoom = 1;
    }

    actualizar(jugador, jugador2, lienzo, modoJuego, opciones = {}) {
        if (!jugador || !lienzo || lienzo.width <= 0 || lienzo.height <= 0) return;

        const reservaInferior = Math.max(0, opciones.reservaInferior || 0);
        const altoUtilPantalla = Math.max(180, lienzo.height - reservaInferior);
        const anchoTotal = MAPA_ANCHO + MARGEN_BORDE_CAMARA * 2;

        // En pantallas compactas (móviles/tablets), ajustar el zoom para mantener
        // un campo de visión justo y legible sin afectar pantallas de escritorio.
        const esRetrato = lienzo.height > lienzo.width;
        const zoomPorAncho = lienzo.width / (esRetrato ? 720 : 940);
        const zoomPorAlto = altoUtilPantalla / 600;
        const zoomBase = Math.max(0.46, Math.min(1, zoomPorAncho, zoomPorAlto));

        let px, py;
        this.zoom = zoomBase;

        if (modoJuego === '2j' && jugador2) {
            if (!jugador.muerto && !jugador2.muerto) {
                px = (jugador.posicion.x + jugador.ancho / 2 + jugador2.posicion.x + jugador2.ancho / 2) / 2;
                py = (jugador.posicion.y + jugador.alto / 2 + jugador2.posicion.y + jugador2.alto / 2) / 2;

                const minX = Math.min(jugador.posicion.x, jugador2.posicion.x);
                const maxX = Math.max(jugador.posicion.x + jugador.ancho, jugador2.posicion.x + jugador2.ancho);
                const minY = Math.min(jugador.posicion.y, jugador2.posicion.y);
                const maxY = Math.max(jugador.posicion.y + jugador.alto, jugador2.posicion.y + jugador2.alto);

                const anchoNecesario = (maxX - minX) + 320;
                const altoNecesario = (maxY - minY) + 240;
                const zoomMin = Math.min(lienzo.width / anchoTotal, altoUtilPantalla / MAPA_ALTO, zoomBase);
                this.zoom = Math.max(
                    zoomMin,
                    Math.min(zoomBase, lienzo.width / anchoNecesario, altoUtilPantalla / altoNecesario)
                );
            } else if (!jugador2.muerto) {
                px = jugador2.posicion.x + jugador2.ancho / 2;
                py = jugador2.posicion.y + jugador2.alto / 2;
            } else {
                px = jugador.posicion.x + jugador.ancho / 2;
                py = jugador.posicion.y + jugador.alto / 2;
            }
        } else {
            px = jugador.posicion.x + jugador.ancho / 2;
            py = jugador.posicion.y + jugador.alto / 2;
        }

        const vistaAncho = lienzo.width / this.zoom;
        const vistaAltoUtil = altoUtilPantalla / this.zoom;

        this.x = px - vistaAncho / 2;
        this.y = py - vistaAltoUtil / 2;

        if (vistaAncho >= anchoTotal) {
            this.x = (MAPA_ANCHO - vistaAncho) / 2;
        } else {
            this.x = Math.max(-MARGEN_BORDE_CAMARA, Math.min(this.x, MAPA_ANCHO + MARGEN_BORDE_CAMARA - vistaAncho));
        }

        if (vistaAltoUtil >= MAPA_ALTO) {
            // Anclar el suelo sobre la zona útil (encima del panel táctil si existe)
            this.y = MAPA_ALTO - vistaAltoUtil;
        } else {
            this.y = Math.max(0, Math.min(this.y, MAPA_ALTO - vistaAltoUtil));
        }
    }
}