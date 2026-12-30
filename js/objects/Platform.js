// ============================================================
// CLASE PLATAFORMA (con caché de capa offscreen por mapa)
// ============================================================
import { MAPA_ANCHO, MAPA_ALTO } from '../constants.js?v=8.0';

export class Plataforma {
    constructor({ x, y, ancho, alto }) {
        this.posicion = { x, y };
        this.ancho = ancho;
        this.alto = alto;
    }

    dibujar(ctx) {
        const { x, y } = this.posicion;

        // Relleno con degradado vertical: más claro arriba, más oscuro abajo
        const degradado = ctx.createLinearGradient(x, y, x, y + this.alto);
        degradado.addColorStop(0, '#8fa3a5');
        degradado.addColorStop(1, '#5f6c6d');
        ctx.fillStyle = degradado;
        ctx.fillRect(x, y, this.ancho, this.alto);

        // Borde oscuro exterior
        ctx.strokeStyle = '#394445';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, this.ancho, this.alto);

        // Borde superior claro: resalta el tope (superficie pisable)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(x + 2, y, this.ancho - 4, 4);
    }
}

const cacheCapasMapa = new Map();

/**
 * Pre-renderiza todas las plataformas de un mapa en un único canvas offscreen.
 * Reduce 11-18 degradados + ~54 draw calls por frame a 1 solo drawImage recortado al viewport.
 */
export function obtenerCapaPlataformas(claveMapa, plataformas) {
    let capa = cacheCapasMapa.get(claveMapa);
    if (capa) return capa;

    const canvas = document.createElement('canvas');
    canvas.width = MAPA_ANCHO;
    canvas.height = MAPA_ALTO;
    const octx = canvas.getContext('2d');

    for (let i = 0; i < plataformas.length; i++) {
        plataformas[i].dibujar(octx);
    }

    cacheCapasMapa.set(claveMapa, canvas);
    return canvas;
}
