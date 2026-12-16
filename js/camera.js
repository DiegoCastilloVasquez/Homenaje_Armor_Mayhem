// ============================================================
// CLASE CÁMARA
// ============================================================
import { MAPA_ANCHO, MAPA_ALTO } from './constants.js?v=4.0';

export class Camara {
    constructor() {
        this.x = 0;
        this.y = 0;
        this.zoom = 1;
    }

    actualizar(jugador, jugador2, lienzo, modoJuego) {
        if (!jugador) return;

        let px, py;
        this.zoom = 1;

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
                const zoomMin = Math.min(lienzo.width / MAPA_ANCHO, lienzo.height / MAPA_ALTO, 1);
                this.zoom = Math.max(zoomMin, Math.min(1, lienzo.width / anchoNecesario, lienzo.height / altoNecesario));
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
        const vistaAlto = lienzo.height / this.zoom;

        this.x = px - vistaAncho / 2;
        this.y = py - vistaAlto / 2;

        if (vistaAncho >= MAPA_ANCHO) {
            this.x = (MAPA_ANCHO - vistaAncho) / 2;
        } else {
            this.x = Math.max(0, Math.min(this.x, MAPA_ANCHO - vistaAncho));
        }

        if (vistaAlto >= MAPA_ALTO) {
            this.y = (MAPA_ALTO - vistaAlto) / 2;
        } else {
            this.y = Math.max(0, Math.min(this.y, MAPA_ALTO - vistaAlto));
        }
    }
}