// ============================================================
// CLASE PARTICULA (con Object Pool y renderizado ultra ligero)
// ============================================================
import { GRAVEDAD, MAX_PARTICULAS } from '../constants.js?v=8.0';

const poolParticulas = [];

export class Particula {
    constructor({ x = 0, y = 0, radio = 2, color = 'white' } = {}) {
        this.posicion = { x, y };
        this.velocidad = { x: 0, y: 0 };
        this.radio = radio;
        this.color = color;
        this.vida = 100;
        this.opacidad = 1;
        this.reiniciar(x, y, radio, color);
    }

    reiniciar(x, y, radio, color) {
        this.posicion.x = x;
        this.posicion.y = y;
        this.velocidad.x = (Math.random() - 0.5) * 8;
        this.velocidad.y = (Math.random() - 0.5) * 8;
        this.radio = radio;
        this.color = color;
        this.vida = 100;
        this.opacidad = 1;
        return this;
    }

    /**
     * Obtiene una partícula reutilizada del pool sin generar basura para el GC.
     */
    static crear(lista, x, y, radio, color, limite = MAX_PARTICULAS) {
        if (!lista || lista.length >= limite) return null;
        const p = poolParticulas.length > 0
            ? poolParticulas.pop().reiniciar(x, y, radio, color)
            : new Particula({ x, y, radio, color });
        lista.push(p);
        return p;
    }

    static liberar(particula) {
        if (poolParticulas.length < MAX_PARTICULAS * 2) {
            poolParticulas.push(particula);
        }
    }

    static limpiarLista(lista) {
        while (lista.length > 0) {
            Particula.liberar(lista.pop());
        }
    }

    actualizar(dt) {
        this.velocidad.y += GRAVEDAD * 0.1 * dt;
        this.posicion.x += this.velocidad.x * dt;
        this.posicion.y += this.velocidad.y * dt;
        this.vida -= 2 * dt;
        this.opacidad = this.vida > 0 ? (this.vida < 100 ? this.vida * 0.01 : 1) : 0;
    }

    /**
     * Dibujo rápido sin ctx.save()/restore() ni path/arc por partícula.
     * Quien invoca debe restaurar ctx.globalAlpha = 1 al finalizar el lote.
     */
    dibujarRapido(ctx) {
        const r = this.radio;
        const d = r * 2;
        ctx.globalAlpha = this.opacidad;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.posicion.x - r, this.posicion.y - r, d, d);
    }
}
