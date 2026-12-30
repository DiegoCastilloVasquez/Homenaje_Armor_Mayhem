// ============================================================
// CLASE ENTIDAD (base para jugadores y enemigos — optimizada)
// ============================================================
import {
    GRAVEDAD,
    VEL_SALTO,
    VEL_CAIDA_MAX,
    FRICCION_SUELO,
    FRICCION_AIRE,
    LN_FRICCION_SUELO,
    LN_FRICCION_AIRE,
    LN_SUAVIZADO_ANIM,
    VEL_PROYECTIL,
    RADIO_PROYECTIL,
    MAPA_ANCHO,
    MAPA_ALTO
} from '../constants.js?v=8.0';
import { Proyectil } from '../objects/Projectile.js?v=8.0';
import { Particula } from '../objects/Particle.js?v=8.0';
import { audio } from '../audio.js?v=8.0';

// ============================================================
// CACHÉ DE SPRITES MODULARES DE ENTIDAD Y ETIQUETAS DE NOMBRE
// Pre-renderiza casco (con visor neón), torso (con degradado y reactor),
// jetpack y fusil UNA sola vez por color, eliminando shadowBlur,
// createLinearGradient y ~80 llamadas Canvas por entidad y frame.
// ============================================================
const cacheSpritesEntidad = new Map();
const cacheEtiquetasNombre = new Map();
const DOS_PI = Math.PI * 2;
const MEDIO_PI = Math.PI * 0.5;
const TRES_MEDIOS_PI = Math.PI * 1.5;

function parsearRGB(hex) {
    if (!hex || typeof hex !== 'string' || hex.length < 7) return [52, 152, 219];
    const r = parseInt(hex.substring(1, 3), 16);
    const g = parseInt(hex.substring(3, 5), 16);
    const b = parseInt(hex.substring(5, 7), 16);
    return [
        Number.isNaN(r) ? 52 : r,
        Number.isNaN(g) ? 152 : g,
        Number.isNaN(b) ? 219 : b
    ];
}

function crearPaleta(colorBase, recibiendoDaño) {
    const [r, g, b] = parsearRGB(colorBase);
    return {
        colorArmorBase: recibiendoDaño ? '#ffffff' : colorBase,
        colorOscuro: recibiendoDaño ? '#d5e0ea' : `rgb(${Math.max(12, r - 55)}, ${Math.max(12, g - 55)}, ${Math.max(12, b - 55)})`,
        colorBrillo: recibiendoDaño ? '#ffffff' : `rgb(${Math.min(255, r + 45)}, ${Math.min(255, g + 45)}, ${Math.min(255, b + 45)})`,
        colorChasis: recibiendoDaño ? '#4a5568' : '#191d24',
        colorPlacas: recibiendoDaño ? '#9aa5b5' : '#2c3442',
        colorVisor: recibiendoDaño ? '#ffffff' : '#00f6ff'
    };
}

function trazarRectRedondeado(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
        return;
    }
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
}

function crearSpriteJetpack(pal) {
    const pad = 3;
    const w = 9;
    const h = 22;
    const canvas = document.createElement('canvas');
    canvas.width = w + pad * 2;
    canvas.height = h + 4 + pad * 2;
    const ctx = canvas.getContext('2d');
    ctx.translate(pad, pad);

    ctx.fillStyle = '#222831';
    ctx.strokeStyle = '#12161c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    trazarRectRedondeado(ctx, 0, 0, w, h, 3);
    ctx.fill();
    ctx.stroke();

    // Banda luminosa
    ctx.fillStyle = pal.colorVisor;
    ctx.fillRect(2, 4, w - 4, 2.5);

    // Boquilla inferior
    ctx.fillStyle = '#111';
    ctx.fillRect(1.5, h, w - 3, 4);

    return { canvas, ox: pad, oy: pad };
}

function crearSpriteTorso(pal, alto, orientacion) {
    const pad = 12;
    const torsoAncho = 26;
    const torsoAlto = alto * 0.36;
    const centroX = torsoAncho * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(torsoAncho + pad * 2);
    canvas.height = Math.ceil(torsoAlto + pad * 2);
    const ctx = canvas.getContext('2d');
    ctx.translate(pad, pad);

    // Traje subyacente oscuro
    ctx.fillStyle = pal.colorChasis;
    ctx.fillRect(2, 0, torsoAncho - 4, torsoAlto);

    // Placa pectoral con degradado metálico (calculado una sola vez)
    const gradPechera = ctx.createLinearGradient(0, 0, torsoAncho, torsoAlto);
    gradPechera.addColorStop(0, pal.colorBrillo);
    gradPechera.addColorStop(0.5, pal.colorArmorBase);
    gradPechera.addColorStop(1, pal.colorOscuro);

    ctx.fillStyle = gradPechera;
    ctx.strokeStyle = '#15191e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(4, 0);
    ctx.lineTo(torsoAncho - 4, 0);
    ctx.lineTo(torsoAncho, 4);
    ctx.lineTo(torsoAncho - 2, torsoAlto - 5);
    ctx.lineTo(2, torsoAlto - 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Costura vertical sutil
    ctx.strokeStyle = 'rgba(21, 25, 30, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(centroX, 16);
    ctx.lineTo(centroX, torsoAlto - 5);
    ctx.stroke();

    // Cinturón táctico
    ctx.fillStyle = '#16191f';
    ctx.fillRect(2, torsoAlto - 5, torsoAncho - 4, 5);
    ctx.strokeStyle = '#0f1115';
    ctx.lineWidth = 1;
    ctx.strokeRect(2, torsoAlto - 5, torsoAncho - 4, 5);

    // Hebilla metálica
    ctx.fillStyle = '#7f8c8d';
    ctx.fillRect(centroX - 3.5, torsoAlto - 5.5, 7, 6);
    ctx.fillStyle = '#bdc3c7';
    ctx.fillRect(centroX - 1.5, torsoAlto - 4.5, 3, 4);

    // Reactor pectoral con glow horneado una sola vez
    const coreX = centroX + (orientacion === 1 ? 2 : -2);
    const coreY = 9;
    ctx.save();
    ctx.shadowColor = pal.colorVisor;
    ctx.shadowBlur = 7;
    ctx.fillStyle = pal.colorVisor;
    ctx.beginPath();
    ctx.arc(coreX, coreY, 3.2, 0, DOS_PI);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(coreX, coreY, 1.3, 0, DOS_PI);
    ctx.fill();
    ctx.restore();

    return { canvas, ox: pad + centroX, oy: pad };
}

function crearSpriteCabeza(pal, orientacion) {
    const radioCasco = 13;
    const pad = 16; // Espacio suficiente para el glow del visor sin recortes
    const tam = (radioCasco + pad) * 2;
    const cx = tam * 0.5;
    const cy = tam * 0.5;

    const canvas = document.createElement('canvas');
    canvas.width = tam;
    canvas.height = tam;
    const ctx = canvas.getContext('2d');

    // Casco principal con degradado
    const gradCasco = ctx.createLinearGradient(cx - radioCasco, cy - radioCasco, cx + radioCasco, cy + radioCasco);
    gradCasco.addColorStop(0, pal.colorBrillo);
    gradCasco.addColorStop(0.5, pal.colorArmorBase);
    gradCasco.addColorStop(1, pal.colorOscuro);

    ctx.fillStyle = gradCasco;
    ctx.strokeStyle = '#12161b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radioCasco - 1, 0, DOS_PI);
    ctx.fill();
    ctx.stroke();

    // Cresta superior reforzada
    ctx.fillStyle = pal.colorPlacas;
    ctx.fillRect(cx - 3, cy - radioCasco + 1, 6, 5);

    // Auricular / filtro lateral
    ctx.fillStyle = '#1c2128';
    const orejeraX = orientacion === 1 ? cx - radioCasco + 2 : cx + radioCasco - 6;
    ctx.fillRect(orejeraX, cy - 2, 4, 8);

    // Visor táctico neón (glow horneado UNA sola vez)
    const visorAncho = 13;
    const visorAlto = 5;
    const visorX = orientacion === 1 ? cx - 1 : cx - visorAncho + 1;
    const visorY = cy - 2;

    ctx.save();
    ctx.shadowColor = pal.colorVisor;
    ctx.shadowBlur = 11;

    ctx.fillStyle = '#0a0d11';
    ctx.strokeStyle = '#1a222d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    trazarRectRedondeado(ctx, visorX - 1, visorY - 1, visorAncho + 2, visorAlto + 2, 2);
    ctx.fill();
    ctx.stroke();

    const gradVisor = ctx.createLinearGradient(visorX, visorY, visorX, visorY + visorAlto);
    gradVisor.addColorStop(0, '#ffffff');
    gradVisor.addColorStop(0.3, pal.colorVisor);
    gradVisor.addColorStop(1, '#0099cc');

    ctx.fillStyle = gradVisor;
    ctx.beginPath();
    trazarRectRedondeado(ctx, visorX, visorY, visorAncho, visorAlto, 1.5);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(visorX + (orientacion === 1 ? 3 : 2), visorY + 1, visorAncho * 0.5, 1.5);
    ctx.restore();

    return { canvas, ox: cx, oy: cy };
}

function crearSpriteRifle(pal, retroceso) {
    // Coordenadas locales centradas en el hombro (0, 0)
    // X cubre [-8, 52], Y cubre [-12, 16]
    const ox = 10;
    const oy = 12;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 28;
    const ctx = canvas.getContext('2d');
    ctx.translate(ox, oy);

    // Hombro / Manga
    ctx.fillStyle = pal.colorChasis;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, DOS_PI);
    ctx.fill();

    // Hombrera balística reforzada
    ctx.fillStyle = pal.colorArmorBase;
    ctx.strokeStyle = pal.colorOscuro;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    trazarRectRedondeado(ctx, -4, -7, 12, 14, 3);
    ctx.fill();
    ctx.stroke();

    const aX = 8 + retroceso;
    const aY = -4;

    // Cuerpo receptor del fusil
    ctx.fillStyle = '#21262d';
    ctx.strokeStyle = '#0e1116';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    trazarRectRedondeado(ctx, aX, aY, 28, 9, 2);
    ctx.fill();
    ctx.stroke();

    // Detalle de color de equipo
    ctx.fillStyle = pal.colorArmorBase;
    ctx.fillRect(aX + 4, aY + 2, 12, 2.5);

    // Mira holográfica superior
    ctx.fillStyle = '#15171c';
    ctx.fillRect(aX + 8, aY - 4, 14, 4);
    ctx.fillStyle = pal.colorVisor;
    ctx.fillRect(aX + 11, aY - 3, 8, 1.5);

    // Cañón alargado y bocacha
    ctx.fillStyle = '#2c3440';
    ctx.fillRect(aX + 28, aY + 1, 10, 5);
    ctx.fillStyle = '#15171c';
    ctx.fillRect(aX + 38, aY, 3, 7);

    // Cargador curvo / batería
    ctx.fillStyle = '#1f242d';
    ctx.fillRect(aX + 12, aY + 8, 6, 8);
    ctx.fillStyle = pal.colorVisor;
    ctx.fillRect(aX + 14, aY + 10, 2, 4);

    // Empuñadura y mano
    ctx.fillStyle = pal.colorPlacas;
    ctx.fillRect(aX + 3, aY + 5, 6, 6);
    ctx.fillStyle = pal.colorArmorBase;
    ctx.beginPath();
    ctx.arc(aX + 5, aY + 4, 4, 0, DOS_PI);
    ctx.fill();

    return { canvas, ox, oy };
}

function obtenerSpritesEntidad(colorBase, alto, recibiendoDaño) {
    const clave = `${colorBase}|${alto}|${recibiendoDaño ? 1 : 0}`;
    let pack = cacheSpritesEntidad.get(clave);
    if (pack) return pack;

    const pal = crearPaleta(colorBase, recibiendoDaño);
    pack = {
        pal,
        jetpack: crearSpriteJetpack(pal),
        torsoDer: crearSpriteTorso(pal, alto, 1),
        torsoIzq: crearSpriteTorso(pal, alto, -1),
        cabezaDer: crearSpriteCabeza(pal, 1),
        cabezaIzq: crearSpriteCabeza(pal, -1),
        rifleNormal: crearSpriteRifle(pal, 0),
        rifleRetroceso: crearSpriteRifle(pal, -5)
    };
    cacheSpritesEntidad.set(clave, pack);
    return pack;
}

function obtenerSpriteNombre(nombre, color) {
    const colorFinal = color || 'white';
    const clave = `${nombre}|${colorFinal}`;
    let sprite = cacheEtiquetasNombre.get(clave);
    if (sprite) return sprite;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 13px Consolas';
    const anchoTexto = Math.ceil(ctx.measureText(nombre).width);
    const padX = 6;
    const alto = 20;

    canvas.width = anchoTexto + padX * 2;
    canvas.height = alto;

    ctx.font = 'bold 13px Consolas';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
    const cx = canvas.width * 0.5;
    const baseY = 15;
    ctx.strokeText(nombre, cx, baseY);
    ctx.fillStyle = colorFinal;
    ctx.fillText(nombre, cx, baseY);

    sprite = { canvas, halfW: cx, baseY };
    cacheEtiquetasNombre.set(clave, sprite);
    return sprite;
}

export class Entidad {
    constructor({ x, y, ancho, alto, color, velocidadMax = 5, salud = 100, listaProyectiles = null, listaParticulas = null, id = '', nombre = '', equipo = null, esHumano = false }) {
        this.id = id;
        this.nombre = nombre;
        this.equipo = equipo;
        this.esHumano = esHumano;
        this.bajas = 0;
        this.muertes = 0;
        this.posicion = { x, y };
        this.velocidad = { x: 0, y: 0 };
        this.ancho = ancho;
        this.alto = alto;
        this.colorBase = color;
        this.colorProyectil = null;
        this.velocidadMax = velocidadMax;
        this.salud = salud;
        this.saludMaxima = salud;
        this.enElSuelo = false;
        this.bloqueadoHorizontal = false;
        this._acelerando = false;
        this.muerto = false;
        this.tiempoReaparicion = 0;
        this.orientacion = 1;
        this._listaParticulas = listaParticulas;
        this.tiempo = 0;
        this.faseCarrera = 0;
        this.intensidadCarrera = 0;
        this.intensidadAire = 0;
        this.tiempoFlashDaño = 0;
        this.tiempoInvulnerabilidad = 0;
        this.esperaDisparo = 0;
        this.arma = {
            cadencia: 10,
            ultimoDisparo: 100,
            listaProyectiles: listaProyectiles,
            longitudCanon: 48
        };
        this.tonoArma = 1;
        this.callbackMuerte = null;
        this.puntosDeReaparicion = null;
        this.objetivos = [];
        this.todasLasEntidades = null;
        this.apuntado = { x: x + ancho / 2 + 1, y: y + alto / 2 };

        // Buffer reutilizable para evitar asignaciones en obtenerHombro()
        this._hombro = { x: 0, y: 0 };
        this._escalaParticulas = 1;

        // Pre-generar sprites en caché (normal y hit-flash) para evitar tirones en el primer golpe
        this._spritesNormal = obtenerSpritesEntidad(this.colorBase, this.alto, false);
        this._spritesFlash = obtenerSpritesEntidad(this.colorBase, this.alto, true);
    }

    esAliado(otra) {
        return Boolean(otra && otra !== this && this.equipo && otra.equipo && this.equipo === otra.equipo);
    }

    esEnemigo(otra) {
        return Boolean(otra && otra !== this && !this.esAliado(otra));
    }

    _obtenerBobbingY() {
        const bobbingInactivo = Math.sin(this.tiempo * 2.5) * 0.7;
        const bobbingCarrera = -1.4 * Math.cos(2 * this.faseCarrera);
        const bobbingSuelo = bobbingInactivo * (1 - this.intensidadCarrera) + bobbingCarrera * this.intensidadCarrera;
        return bobbingSuelo * (1 - this.intensidadAire);
    }

    obtenerHombro() {
        this._hombro.x = this.posicion.x + this.ancho * 0.5;
        this._hombro.y = this.posicion.y + this.alto * 0.28 + this._obtenerBobbingY() + 5;
        return this._hombro;
    }

    _dibujarPierna(ctx, hipX, caderaY, esDelantera, fase, orientacion, intensidadCarrera, intensidadAire, intensidadMov, largoMuslo, largoEspinilla, pal) {
        const s = Math.sin(fase);
        const c = Math.cos(fase);

        const musloCarrera = s * 0.62;
        const rodillaCarrera = Math.max(0.08, 0.42 + 0.48 * c - 0.18 * s);

        let inclinacionAire = this.velocidad.x * orientacion * 0.045;
        if (inclinacionAire < -0.22) inclinacionAire = -0.22;
        else if (inclinacionAire > 0.22) inclinacionAire = 0.22;

        const musloAire = (esDelantera ? 0.22 : -0.18) - inclinacionAire;
        const rodillaAire = esDelantera ? 0.42 : 0.35;

        const anguloMuslo = musloCarrera * intensidadCarrera + musloAire * intensidadAire;
        const doblezRodilla = rodillaCarrera * intensidadCarrera + rodillaAire * intensidadAire;

        const tonoColor = esDelantera ? pal.colorArmorBase : pal.colorOscuro;
        const botaX = orientacion === 1
            ? (esDelantera ? -2.5 : -4.5) * (1 - intensidadMov) + (-3.5) * intensidadMov
            : (esDelantera ? -8.5 : -6.5) * (1 - intensidadMov) + (-7.5) * intensidadMov;

        ctx.save();
        ctx.translate(hipX, caderaY);
        ctx.rotate(-orientacion * anguloMuslo);

        // Malla interior + blindaje de muslo (fillRect es 4-6x más rápido que roundRect)
        ctx.fillStyle = pal.colorChasis;
        ctx.fillRect(-3.5, 0, 7, largoMuslo);

        const musloH = largoMuslo * 0.88;
        ctx.fillStyle = tonoColor;
        ctx.fillRect(-4.5, 0, 9, musloH);
        ctx.strokeStyle = pal.colorOscuro;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-4.5, 0, 9, musloH);

        // Articulación de la rodilla
        ctx.translate(0, largoMuslo);
        ctx.rotate(orientacion * doblezRodilla);

        // Malla interior + espinillera balística
        const mallaH = largoEspinilla > 4 ? largoEspinilla - 2 : 2;
        ctx.fillStyle = pal.colorChasis;
        ctx.fillRect(-3.5, 0, 7, mallaH);

        const espH = largoEspinilla > 9.5 ? largoEspinilla - 5.5 : 4;
        ctx.fillStyle = tonoColor;
        ctx.fillRect(-4.5, 1.5, 9, espH);
        ctx.strokeStyle = pal.colorOscuro;
        ctx.strokeRect(-4.5, 1.5, 9, espH);

        // Bota táctica blindada
        ctx.fillStyle = '#17191d';
        ctx.fillRect(botaX, largoEspinilla - 5, 11, 5);

        // Rodillera reforzada
        ctx.fillStyle = pal.colorPlacas;
        ctx.fillRect(-3.2, -3.2, 6.4, 6.4);

        ctx.restore();
    }

    dibujar(ctx) {
        const px = this.posicion.x;
        const py = this.posicion.y;
        const ancho = this.ancho;
        const alto = this.alto;

        const tiempo = this.tiempo;
        const enElSuelo = this.enElSuelo;
        const disparando = this.arma.ultimoDisparo < 3;
        const recibiendoDaño = this.tiempoFlashDaño > 0;

        const centroX = ancho * 0.5;
        const bobbingY = this._obtenerBobbingY();
        const torsoY = alto * 0.28 + bobbingY;

        const hombroGlobalX = px + centroX;
        const hombroGlobalY = py + torsoY + 5;
        const angulo = Math.atan2(this.apuntado.y - hombroGlobalY, this.apuntado.x - hombroGlobalX);

        const anguloNorm = ((angulo % DOS_PI) + DOS_PI) % DOS_PI;
        const miraDerecha = anguloNorm <= MEDIO_PI || anguloNorm >= TRES_MEDIOS_PI;
        const orientacion = miraDerecha ? 1 : -1;
        this.orientacion = orientacion;

        const sprites = recibiendoDaño ? this._spritesFlash : this._spritesNormal;
        const pal = sprites.pal;
        const caderaY = alto * 0.60 + bobbingY;

        ctx.save();
        if (this.tiempoInvulnerabilidad > 0 && ((this.tiempoInvulnerabilidad / 6) | 0) % 2 === 0) {
            ctx.globalAlpha = 0.45;
        }
        ctx.translate(px, py);

        // -------------------------------------------------------------
        // 1. JETPACK (Sprite pre-renderizado + llama ligera sin shadowBlur)
        // -------------------------------------------------------------
        const jetpackX = orientacion === 1 ? centroX - 17 : centroX + 8;
        const jetpackY = alto * 0.23 + bobbingY;
        const jp = sprites.jetpack;
        ctx.drawImage(jp.canvas, jetpackX - jp.ox, jetpackY - jp.oy);

        const boquillaY = jetpackY + 26;
        if (!enElSuelo) {
            const llamaLargo = 12 + Math.sin(tiempo * 35) * 5 + (Math.sin(tiempo * 87) * 0.5 + 0.5) * 5;
            const jpMidX = jetpackX + 4.5;

            // Halo exterior cálido (reemplaza shadowBlur=12 con ~50x menos costo)
            ctx.fillStyle = 'rgba(255, 102, 0, 0.30)';
            ctx.beginPath();
            ctx.moveTo(jetpackX - 0.5, boquillaY);
            ctx.lineTo(jpMidX, boquillaY + llamaLargo + 5);
            ctx.lineTo(jetpackX + 9.5, boquillaY);
            ctx.closePath();
            ctx.fill();

            // Llama principal
            ctx.fillStyle = '#ffaa00';
            ctx.beginPath();
            ctx.moveTo(jetpackX + 1.5, boquillaY);
            ctx.lineTo(jpMidX, boquillaY + llamaLargo);
            ctx.lineTo(jetpackX + 7.5, boquillaY);
            ctx.closePath();
            ctx.fill();

            // Núcleo blanco caliente
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(jetpackX + 2.5, boquillaY);
            ctx.lineTo(jpMidX, boquillaY + llamaLargo * 0.5);
            ctx.lineTo(jetpackX + 6.5, boquillaY);
            ctx.closePath();
            ctx.fill();
        } else {
            ctx.fillStyle = 'rgba(0, 229, 255, 0.4)';
            ctx.fillRect(jetpackX + 3.5, boquillaY, 2, 2);
        }

        // -------------------------------------------------------------
        // 2. PIERNAS ARTICULADAS (cero asignaciones)
        // -------------------------------------------------------------
        const intensidadCarrera = this.intensidadCarrera;
        const intensidadAire = this.intensidadAire;
        const intensidadMov = intensidadCarrera + intensidadAire > 1 ? 1 : intensidadCarrera + intensidadAire;
        const largoPiernaBase = (alto - caderaY) * (1 - intensidadMov) + (alto * 0.388) * intensidadMov;
        const largoMuslo = largoPiernaBase * 0.48;
        const largoEspinilla = largoPiernaBase * 0.52;

        const separacionCadera = 6.5 * (1 - intensidadMov) + 2.0 * intensidadCarrera + 4.5 * intensidadAire;
        const hipTraseraX = centroX - orientacion * separacionCadera;
        const hipDelanteraX = centroX + orientacion * separacionCadera;

        this._dibujarPierna(ctx, hipTraseraX, caderaY, false, this.faseCarrera + Math.PI, orientacion, intensidadCarrera, intensidadAire, intensidadMov, largoMuslo, largoEspinilla, pal);

        // -------------------------------------------------------------
        // 3. BRAZO TRASERO DE APOYO
        // -------------------------------------------------------------
        ctx.save();
        ctx.translate(centroX, torsoY + 5);
        ctx.rotate(angulo);
        if (!miraDerecha) {
            ctx.scale(1, -1);
        }
        ctx.fillStyle = pal.colorChasis;
        ctx.fillRect(-1, 2, 14, 4);
        ctx.fillStyle = pal.colorPlacas;
        ctx.fillRect(10.5, 1.5, 5, 5);
        ctx.restore();

        // Pierna delantera
        this._dibujarPierna(ctx, hipDelanteraX, caderaY, true, this.faseCarrera, orientacion, intensidadCarrera, intensidadAire, intensidadMov, largoMuslo, largoEspinilla, pal);

        // -------------------------------------------------------------
        // 4. TORSO Y CORAZA PECTORAL (1 solo drawImage)
        // -------------------------------------------------------------
        const torsoSprite = miraDerecha ? sprites.torsoDer : sprites.torsoIzq;
        ctx.drawImage(torsoSprite.canvas, centroX - torsoSprite.ox, torsoY - torsoSprite.oy);

        // -------------------------------------------------------------
        // 5. CABEZA Y CASCO MILITAR (1 solo drawImage con visor neón horneado)
        // -------------------------------------------------------------
        const cabezaSprite = miraDerecha ? sprites.cabezaDer : sprites.cabezaIzq;
        ctx.drawImage(cabezaSprite.canvas, centroX - cabezaSprite.ox, alto * 0.16 + bobbingY - cabezaSprite.oy);

        // -------------------------------------------------------------
        // 6. BRAZO PRINCIPAL Y FUSIL TÁCTICO (1 solo drawImage)
        // -------------------------------------------------------------
        ctx.save();
        ctx.translate(centroX, torsoY + 5);
        ctx.rotate(angulo);
        if (!miraDerecha) {
            ctx.scale(1, -1);
        }

        const rifleSprite = disparando ? sprites.rifleRetroceso : sprites.rifleNormal;
        ctx.drawImage(rifleSprite.canvas, -rifleSprite.ox, -rifleSprite.oy);

        // DESTELLO DE DISPARO (sin shadowBlur, con halo translúcido ligero)
        if (disparando) {
            const puntaX = 44; // 8 - 5 + 41
            const puntaY = -0.5; // -4 + 3.5

            // Halo exterior cian
            ctx.fillStyle = 'rgba(0, 246, 255, 0.28)';
            ctx.beginPath();
            ctx.arc(puntaX + 4, puntaY, 11, 0, DOS_PI);
            ctx.fill();

            // Picos de plasma
            ctx.fillStyle = pal.colorVisor;
            ctx.beginPath();
            ctx.moveTo(puntaX, puntaY - 8);
            ctx.lineTo(puntaX + 14, puntaY);
            ctx.lineTo(puntaX, puntaY + 8);
            ctx.lineTo(puntaX + 4, puntaY);
            ctx.closePath();
            ctx.fill();

            // Núcleo blanco
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(puntaX + 4, puntaY, 4.5, 0, DOS_PI);
            ctx.fill();
        }

        ctx.restore();
        ctx.restore();
    }

    dibujarNombre(ctx, nombre, color, mostrarBarraSalud = false) {
        if (this.muerto) return;
        const centroX = this.posicion.x + this.ancho * 0.5;

        if (mostrarBarraSalud) {
            const barraAncho = 40;
            const barraAlto = 5;
            const bx = centroX - 20;
            const by = this.posicion.y - 11;
            const prop = this.salud > 0 ? (this.salud < this.saludMaxima ? this.salud / this.saludMaxima : 1) : 0;

            ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
            ctx.fillRect(bx - 1, by - 1, barraAncho + 2, barraAlto + 2);
            ctx.fillStyle = prop > 0.5 ? '#2ecc71' : prop > 0.25 ? '#f39c12' : '#e74c3c';
            ctx.fillRect(bx, by, barraAncho * prop, barraAlto);
        }

        const etiquetaY = mostrarBarraSalud ? this.posicion.y - 16 : this.posicion.y - 10;
        const sprite = obtenerSpriteNombre(nombre, color);
        ctx.drawImage(sprite.canvas, centroX - sprite.halfW, etiquetaY - sprite.baseY);
    }

    _actualizarEstadoBase(dt) {
        if (this.muerto) {
            this.tiempoReaparicion -= dt;
            if (this.tiempoReaparicion <= 0) {
                this.reaparecer(this.puntosDeReaparicion);
            }
            return true;
        }

        if (this.tiempoFlashDaño > 0) {
            this.tiempoFlashDaño -= dt;
        }
        if (this.tiempoInvulnerabilidad > 0) {
            this.tiempoInvulnerabilidad = Math.max(0, this.tiempoInvulnerabilidad - dt);
        }
        if (this.esperaDisparo > 0) {
            this.esperaDisparo = Math.max(0, this.esperaDisparo - dt);
        }
        this.tiempo += dt * (1 / 60);
        this.arma.ultimoDisparo += dt;
        return false;
    }

    _procesarMovimiento(_dt, _plataformas) {}

    _integrarFisica(dt, plataformas) {
        let dx;
        if (this._acelerando) {
            dx = this.velocidad.x * dt;
        } else {
            const lnFric = this.enElSuelo ? LN_FRICCION_SUELO : LN_FRICCION_AIRE;
            const factor = dt === 1 ? (this.enElSuelo ? FRICCION_SUELO : FRICCION_AIRE) : Math.exp(lnFric * dt);
            dx = this.velocidad.x * ((factor - 1) / lnFric);
            this.velocidad.x *= factor;
            if (Math.abs(this.velocidad.x) < 0.1) this.velocidad.x = 0;
        }

        this.posicion.x += dx;
        this.chequearColisionesHorizontales(plataformas, dx);

        const vEstFinal = Math.min(this.velocidad.y + GRAVEDAD * dt, VEL_CAIDA_MAX);
        const dyMaxEst = Math.max(Math.abs(this.velocidad.y), Math.abs(vEstFinal)) * dt;
        const pasosY = dyMaxEst <= 15 ? 1 : Math.ceil(dyMaxEst / 15);
        const pasoDtY = dt / pasosY;
        for (let paso = 0; paso < pasosY; paso++) {
            const vInicio = this.velocidad.y;
            const vFin = Math.min(vInicio + GRAVEDAD * pasoDtY, VEL_CAIDA_MAX);
            let dy;
            if (vInicio < VEL_CAIDA_MAX && vFin === VEL_CAIDA_MAX) {
                const tCap = (VEL_CAIDA_MAX - vInicio) / GRAVEDAD;
                dy = vInicio * tCap + 0.5 * GRAVEDAD * tCap * tCap + VEL_CAIDA_MAX * (pasoDtY - tCap);
            } else {
                dy = 0.5 * (vInicio + vFin) * pasoDtY;
            }
            this.velocidad.y = vFin;
            this.posicion.y += dy;
            this.chequearColisionesVerticales(plataformas);
            if (this.enElSuelo) break;
        }

        this.aplicarLimitesDelMundo();
    }

    _actualizarAnimacion(dt) {
        const hombro = this.obtenerHombro();
        this.orientacion = this.apuntado.x >= hombro.x ? 1 : -1;

        const rapidezX = Math.abs(this.velocidad.x);
        const factorSuavizado = 1 - Math.exp(LN_SUAVIZADO_ANIM * dt);

        const objetivoCarrera = this.enElSuelo && rapidezX > 0.35
            ? Math.min(1, rapidezX / 2.2)
            : 0;
        const objetivoAire = this.enElSuelo ? 0 : 1;

        this.intensidadCarrera += (objetivoCarrera - this.intensidadCarrera) * factorSuavizado;
        if (this.intensidadCarrera < 0.005) this.intensidadCarrera = 0;

        this.intensidadAire += (objetivoAire - this.intensidadAire) * factorSuavizado;
        if (this.intensidadAire < 0.005) this.intensidadAire = 0;

        if (this.enElSuelo && rapidezX > 0.05) {
            this.faseCarrera = ((this.faseCarrera + this.velocidad.x * this.orientacion * 0.065 * dt) % DOS_PI + DOS_PI) % DOS_PI;
        }
    }

    _procesarAcciones(_dt, _plataformas) {}

    _mantenerApuntado() {}

    actualizar(dt, plataformas) {
        if (this._actualizarEstadoBase(dt)) return;
        this._procesarMovimiento(dt, plataformas);
        this._integrarFisica(dt, plataformas);
        this._actualizarAnimacion(dt);
        this._procesarAcciones(dt, plataformas);
    }

    actualizarCamaraLenta(dt, plataformas) {
        if (this.muerto) return;
        if (this.tiempoFlashDaño > 0) {
            this.tiempoFlashDaño = Math.max(0, this.tiempoFlashDaño - dt);
        }
        if (this.tiempoInvulnerabilidad > 0) {
            this.tiempoInvulnerabilidad = Math.max(0, this.tiempoInvulnerabilidad - dt);
        }
        this.tiempo += dt * (1 / 60);
        this.arma.ultimoDisparo += dt;
        this._acelerando = false;
        this._integrarFisica(dt, plataformas);
        this._actualizarAnimacion(dt);
        this._mantenerApuntado();
    }

    aplicarLimitesDelMundo() {
        if (this.posicion.x < 0) {
            this.posicion.x = 0;
            this.velocidad.x = 0;
            this.bloqueadoHorizontal = true;
        } else if (this.posicion.x + this.ancho > MAPA_ANCHO) {
            this.posicion.x = MAPA_ANCHO - this.ancho;
            this.velocidad.x = 0;
            this.bloqueadoHorizontal = true;
        }

        if (this.posicion.y < 0) {
            this.posicion.y = 0;
            this.velocidad.y = 0;
        }

        if (this.posicion.y > MAPA_ALTO + 100) {
            this.posicion.y = MAPA_ALTO - 50 - this.alto;
            this.velocidad.y = 0;
            this.enElSuelo = true;
        }
    }

    chequearColisionesHorizontales(plataformas, dx = this.velocidad.x) {
        this.bloqueadoHorizontal = false;
        const dirX = dx !== 0 ? dx : this.velocidad.x;

        if (this.posicion.x < 0) {
            this.posicion.x = 0;
            this.velocidad.x = 0;
            this.bloqueadoHorizontal = true;
        } else if (this.posicion.x + this.ancho > MAPA_ANCHO) {
            this.posicion.x = MAPA_ANCHO - this.ancho;
            this.velocidad.x = 0;
            this.bloqueadoHorizontal = true;
        }

        const py = this.posicion.y;
        const pyFin = py + this.alto;
        const ancho = this.ancho;

        for (let i = 0, len = plataformas.length; i < len; i++) {
            const plat = plataformas[i];
            const platY = plat.posicion.y;
            if (pyFin <= platY || py >= platY + plat.alto) continue;
            const platX = plat.posicion.x;
            if (this.posicion.x + ancho > platX && this.posicion.x < platX + plat.ancho) {
                if (dirX > 0) {
                    this.posicion.x = platX - ancho;
                } else if (dirX < 0) {
                    this.posicion.x = platX + plat.ancho;
                }
                this.velocidad.x = 0;
                this.bloqueadoHorizontal = true;
            }
        }
    }

    chequearColisionesVerticales(plataformas) {
        this.enElSuelo = false;
        const px = this.posicion.x;
        const pxFin = px + this.ancho;
        const alto = this.alto;

        for (let i = 0, len = plataformas.length; i < len; i++) {
            const plat = plataformas[i];
            const platX = plat.posicion.x;
            if (pxFin <= platX || px >= platX + plat.ancho) continue;
            const platY = plat.posicion.y;
            if (this.posicion.y + alto > platY && this.posicion.y < platY + plat.alto) {
                if (this.velocidad.y > 0) {
                    this.posicion.y = platY - alto;
                    this.velocidad.y = 0;
                    this.enElSuelo = true;
                } else if (this.velocidad.y < 0) {
                    this.posicion.y = platY + plat.alto;
                    this.velocidad.y = 0;
                }
            }
        }
    }

    saltar() {
        if (this.muerto || !this.enElSuelo) return false;
        this.velocidad.y = VEL_SALTO;
        audio.reproducirSalto(this.posicion.x + this.ancho * 0.5);
        return true;
    }

    _crearChispasBorde(x, y) {
        const cx = x < 0 ? 0 : x > MAPA_ANCHO ? MAPA_ANCHO : x;
        const cy = y < 0 ? 0 : y > MAPA_ALTO ? MAPA_ALTO : y;
        audio.reproducirImpactoPlataforma(cx);
        if (!this._listaParticulas) return;
        const cant = Math.max(1, Math.round(5 * this._escalaParticulas));
        for (let j = 0; j < cant; j++) {
            Particula.crear(this._listaParticulas, cx, cy, Math.random() * 2, 'white');
        }
    }

    disparar(plataformas = null, daño = undefined, desviacion = 0) {
        if (this.esperaDisparo > 0) return;
        if (this.arma.ultimoDisparo >= this.arma.cadencia) {
            this.arma.ultimoDisparo = this.arma.ultimoDisparo >= this.arma.cadencia * 2
                ? 0
                : this.arma.ultimoDisparo - this.arma.cadencia;
            const hombro = this.obtenerHombro();
            const hx = hombro.x;
            const hy = hombro.y;
            const angulo = Math.atan2(this.apuntado.y - hy, this.apuntado.x - hx) + desviacion;

            const dirX = Math.cos(angulo);
            const dirY = Math.sin(angulo);

            this.tiempoInvulnerabilidad = 0;
            audio.reproducirDisparo({ x: hx, tono: this.tonoArma });

            const dañoFinal = daño !== undefined ? daño : 10;
            const largoCanon = this.arma.longitudCanon;
            const salidaX = hx + dirX * largoCanon;
            const salidaY = hy + dirY * largoCanon;

            // Broad-phase AABB del cañón para evitar comprobar plataformas/entidades lejanas
            const canonMinX = (hx < salidaX ? hx : salidaX) - RADIO_PROYECTIL;
            const canonMaxX = (hx > salidaX ? hx : salidaX) + RADIO_PROYECTIL;
            const canonMinY = (hy < salidaY ? hy : salidaY) - RADIO_PROYECTIL;
            const canonMaxY = (hy > salidaY ? hy : salidaY) + RADIO_PROYECTIL;

            const tocaBorde = salidaX < 0 || salidaX > MAPA_ANCHO || salidaY < 0 || salidaY > MAPA_ALTO;

            let hayPlatCerca = false;
            if (plataformas) {
                for (let i = 0, len = plataformas.length; i < len; i++) {
                    const plat = plataformas[i];
                    if (canonMaxX > plat.posicion.x && canonMinX < plat.posicion.x + plat.ancho &&
                        canonMaxY > plat.posicion.y && canonMinY < plat.posicion.y + plat.alto) {
                        hayPlatCerca = true;
                        break;
                    }
                }
            }

            let hayObjCerca = false;
            const objetivos = this.objetivos;
            if (objetivos && objetivos.length > 0) {
                for (let i = 0, len = objetivos.length; i < len; i++) {
                    const obj = objetivos[i];
                    if (obj && !obj.muerto && obj.tiempoInvulnerabilidad <= 0 &&
                        canonMaxX > obj.posicion.x && canonMinX < obj.posicion.x + obj.ancho &&
                        canonMaxY > obj.posicion.y && canonMinY < obj.posicion.y + obj.alto) {
                        hayObjCerca = true;
                        break;
                    }
                }
            }

            if (tocaBorde || hayPlatCerca || hayObjCerca) {
                const pasos = 8;
                const invPasos = largoCanon / pasos;
                for (let s = 0; s <= pasos; s++) {
                    const dist = s * invPasos;
                    const px = hx + dirX * dist;
                    const py = hy + dirY * dist;

                    if (s > 0 && (px < 0 || px > MAPA_ANCHO || py < 0 || py > MAPA_ALTO)) {
                        this._crearChispasBorde(px, py);
                        return;
                    }

                    if (s > 0 && hayPlatCerca) {
                        for (let i = 0, len = plataformas.length; i < len; i++) {
                            const plat = plataformas[i];
                            if (px + RADIO_PROYECTIL > plat.posicion.x && px - RADIO_PROYECTIL < plat.posicion.x + plat.ancho &&
                                py + RADIO_PROYECTIL > plat.posicion.y && py - RADIO_PROYECTIL < plat.posicion.y + plat.alto) {
                                this._crearChispasBorde(px, py);
                                return;
                            }
                        }
                    }

                    if (hayObjCerca) {
                        for (let i = 0, len = objetivos.length; i < len; i++) {
                            const obj = objetivos[i];
                            if (obj && !obj.muerto && obj.tiempoInvulnerabilidad <= 0 && this.esEnemigo(obj) &&
                                px + RADIO_PROYECTIL > obj.posicion.x && px - RADIO_PROYECTIL < obj.posicion.x + obj.ancho &&
                                py + RADIO_PROYECTIL > obj.posicion.y && py - RADIO_PROYECTIL < obj.posicion.y + obj.alto) {
                                if (this._listaParticulas) {
                                    const cant = Math.max(1, Math.round(4 * this._escalaParticulas));
                                    for (let j = 0; j < cant; j++) {
                                        Particula.crear(this._listaParticulas, px, py, Math.random() * 2 + 1, obj.colorBase);
                                    }
                                }
                                obj.recibirDaño(dañoFinal, this);
                                return;
                            }
                        }
                    }
                }
            }

            if (tocaBorde) {
                this._crearChispasBorde(salidaX, salidaY);
                return;
            }

            if (this.arma.listaProyectiles) {
                Proyectil.crear(this.arma.listaProyectiles, {
                    x: salidaX,
                    y: salidaY,
                    velX: dirX * VEL_PROYECTIL,
                    velY: dirY * VEL_PROYECTIL,
                    color: this.colorProyectil || 'yellow',
                    colorBorde: this.colorProyectil ? this.colorBase : null,
                    propietario: this,
                    daño: dañoFinal
                });
            }
        }
    }

    recibirDaño(daño, autor) {
        if (this.muerto || this.tiempoInvulnerabilidad > 0) return;
        this.salud -= daño;
        this.tiempoFlashDaño = 6;
        audio.reproducirImpactoEntidad(this.posicion.x + this.ancho * 0.5);
        if (this.salud <= 0) {
            this.salud = 0;
            this.morir(autor);
        }
    }

    morir(asesino) {
        this.muerto = true;
        this.muertes++;
        this.tiempoReaparicion = 180;
        audio.reproducirMuerte(this.posicion.x + this.ancho * 0.5);

        if (this._listaParticulas) {
            const cant = Math.max(8, Math.round(30 * this._escalaParticulas));
            const cx = this.posicion.x + this.ancho * 0.5;
            const cy = this.posicion.y + this.alto * 0.5;
            for (let i = 0; i < cant; i++) {
                Particula.crear(this._listaParticulas, cx, cy, Math.random() * 3 + 1, this.colorBase);
            }
        }

        if (this.callbackMuerte) {
            this.callbackMuerte(asesino, this);
        }
    }

    reaparecer(puntosDeReaparicion = this.puntosDeReaparicion) {
        this.muerto = false;
        this.salud = this.saludMaxima;
        const puntos = puntosDeReaparicion || this.puntosDeReaparicion;
        if (puntos && puntos.length > 0) {
            const halfW = this.ancho * 0.5;
            const halfH = this.alto * 0.5;
            const objetivos = this.objetivos || [];
            const rivales = [];
            for (let i = 0; i < objetivos.length; i++) {
                const obj = objetivos[i];
                if (obj && obj !== this && !obj.muerto) rivales.push(obj);
            }

            let candidatos = puntos;
            if (rivales.length > 0) {
                const DIST_SEGURA_SQ = 300 * 300;
                const seguros = [];
                let mejorDistSq = -1;
                let mejores = [];

                for (let i = 0; i < puntos.length; i++) {
                    const p = puntos[i];
                    const cx = p.x + halfW;
                    const cy = p.y + halfH;
                    let minDistSq = Infinity;
                    for (let j = 0; j < rivales.length; j++) {
                        const r = rivales[j];
                        const dx = cx - (r.posicion.x + r.ancho * 0.5);
                        const dy = cy - (r.posicion.y + r.alto * 0.5);
                        const dSq = dx * dx + dy * dy;
                        if (dSq < minDistSq) minDistSq = dSq;
                    }
                    if (minDistSq >= DIST_SEGURA_SQ) {
                        seguros.push(p);
                    } else if (seguros.length === 0) {
                        if (minDistSq > mejorDistSq) {
                            mejorDistSq = minDistSq;
                            mejores = [p];
                        } else if (minDistSq === mejorDistSq) {
                            mejores.push(p);
                        }
                    }
                }
                candidatos = seguros.length > 0 ? seguros : mejores;
            }

            if (this.todasLasEntidades && candidatos.length > 1) {
                const libres = [];
                const DIST_LIBRE_SQ = 60 * 60;
                const todas = this.todasLasEntidades;
                for (let i = 0; i < candidatos.length; i++) {
                    const p = candidatos[i];
                    const cx = p.x + halfW;
                    const cy = p.y + halfH;
                    let libre = true;
                    for (let j = 0; j < todas.length; j++) {
                        const ent = todas[j];
                        if (!ent || ent === this || ent.muerto) continue;
                        const dx = cx - (ent.posicion.x + ent.ancho * 0.5);
                        const dy = cy - (ent.posicion.y + ent.alto * 0.5);
                        if (dx * dx + dy * dy < DIST_LIBRE_SQ) {
                            libre = false;
                            break;
                        }
                    }
                    if (libre) libres.push(p);
                }
                if (libres.length > 0) candidatos = libres;
            }

            const punto = candidatos[(Math.random() * candidatos.length) | 0];
            this.posicion.x = punto.x;
            this.posicion.y = punto.y;
        }
        this.velocidad.x = 0;
        this.velocidad.y = 0;
        this.enElSuelo = true;
        this.bloqueadoHorizontal = false;
        this._acelerando = false;
        this.tiempoFlashDaño = 0;
        this.faseCarrera = 0;
        this.intensidadCarrera = 0;
        this.intensidadAire = 0;
        this.tiempoInvulnerabilidad = 90;
        this.esperaDisparo = 15;
        this.arma.ultimoDisparo = this.arma.cadencia;
        this._mantenerApuntado();
        audio.reproducirReaparicion(this.posicion.x + this.ancho * 0.5);
    }
}
