// ============================================================
// CLASE PROYECTIL (con Object Pool y sprites pre-renderizados)
// ============================================================
import { RADIO_PROYECTIL } from '../constants.js?v=8.0';

const poolProyectiles = [];
const cacheSpritesProyectil = new Map();
let siguienteGenProyectil = 1;

function obtenerSpriteProyectil(radio, color, colorBorde) {
    const clave = `${radio}|${color}|${colorBorde || ''}`;
    let sprite = cacheSpritesProyectil.get(clave);
    if (sprite) return sprite;

    const margen = colorBorde ? 3 : 2;
    const tam = Math.ceil((radio + margen) * 2);
    const centro = tam / 2;

    const canvas = document.createElement('canvas');
    canvas.width = tam;
    canvas.height = tam;
    const sctx = canvas.getContext('2d');

    sctx.beginPath();
    sctx.arc(centro, centro, radio, 0, Math.PI * 2);
    sctx.fillStyle = color;
    sctx.fill();
    if (colorBorde) {
        sctx.lineWidth = 2;
        sctx.strokeStyle = colorBorde;
        sctx.stroke();
    }

    sprite = { canvas, half: centro };
    cacheSpritesProyectil.set(clave, sprite);
    return sprite;
}

export class Proyectil {
    constructor({ x = 0, y = 0, velX = 0, velY = 0, radio = RADIO_PROYECTIL, color = 'yellow', colorBorde = null, propietario = null, daño = 10 } = {}) {
        this.posicion = { x, y };
        this.velocidad = { x: velX, y: velY };
        this.radio = radio;
        this.color = color;
        this.colorBorde = colorBorde;
        this.propietario = propietario;
        this.daño = daño;
        this._sprite = null;
        this.reiniciar(x, y, velX, velY, radio, color, colorBorde, propietario, daño);
    }

    reiniciar(x, y, velX, velY, radio, color, colorBorde, propietario, daño) {
        this.posicion.x = x;
        this.posicion.y = y;
        this.velocidad.x = velX;
        this.velocidad.y = velY;
        this.radio = radio !== undefined ? radio : RADIO_PROYECTIL;
        this.color = color;
        this.colorBorde = colorBorde || null;
        this.propietario = propietario;
        this.daño = daño !== undefined ? daño : 10;
        this.gen = siguienteGenProyectil++;
        this._sprite = obtenerSpriteProyectil(this.radio, this.color, this.colorBorde);
        return this;
    }

    static crear(lista, props) {
        const p = poolProyectiles.length > 0
            ? poolProyectiles.pop().reiniciar(
                props.x, props.y, props.velX, props.velY,
                props.radio, props.color, props.colorBorde, props.propietario, props.daño
            )
            : new Proyectil(props);
        if (lista) lista.push(p);
        return p;
    }

    static liberar(proyectil) {
        proyectil.propietario = null;
        if (poolProyectiles.length < 256) {
            poolProyectiles.push(proyectil);
        }
    }

    static limpiarLista(lista) {
        while (lista.length > 0) {
            Proyectil.liberar(lista.pop());
        }
    }

    dibujar(ctx) {
        const sprite = this._sprite;
        ctx.drawImage(sprite.canvas, this.posicion.x - sprite.half, this.posicion.y - sprite.half);
    }
}
