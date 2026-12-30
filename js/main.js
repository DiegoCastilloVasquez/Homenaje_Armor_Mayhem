// ============================================================
// PUNTO DE ENTRADA PRINCIPAL - INICIALIZACIÓN Y BUCLE OPTIMIZADO
// ============================================================
import {
    MAPA_ANCHO,
    MAPA_ALTO,
    MARGEN_BORDE_CAMARA,
    MAX_PARTICULAS,
    CAMARA_LENTA_ESCALA_MIN,
    CAMARA_LENTA_ESCALA_FINAL,
    CAMARA_LENTA_RETARDO_GAMEOVER,
    COLORES_EQUIPO_AZUL,
    COLORES_EQUIPO_ROJO,
    COLORES_FFA,
    obtenerConfigModo
} from './constants.js?v=8.0';
import { estadoJuego } from './state.js?v=8.0';
import { Jugador } from './entities/Player.js?v=8.0';
import { Jugador2 } from './entities/Player2.js?v=8.0';
import { Enemigo } from './entities/Enemy.js?v=8.0';
import { Particula } from './objects/Particle.js?v=8.0';
import { Proyectil } from './objects/Projectile.js?v=8.0';
import { obtenerCapaPlataformas } from './objects/Platform.js?v=8.0';
import { Camara } from './camera.js?v=8.0';
import { Input } from './input.js?v=8.0';
import { ControlesTactiles } from './touchControls.js?v=8.0';
import {
    crearPlataformas,
    obtenerPuntosDeReaparicion,
    obtenerSpawnsInicialesEquipos,
    obtenerSpawnsInicialesFFA
} from './mapData.js?v=8.0';
import { dibujarHUD, resetearHUD } from './hud.js?v=8.0';
import { audio } from './audio.js?v=8.0';

/**
 * Intersección continua exacta entre segmento (x0,y0)->(x0+dx,y0+dy) y AABB.
 * Devuelve el instante t en [0, 1] del primer contacto o -1 si no colisiona.
 */
function tiempoInterseccionSegmentoAABB(x0, y0, dx, dy, rx, ry, rw, rh) {
    let tMin = 0;
    let tMax = 1;

    if (dx > -1e-8 && dx < 1e-8) {
        if (x0 < rx || x0 > rx + rw) return -1;
    } else {
        const invDx = 1 / dx;
        let t1 = (rx - x0) * invDx;
        let t2 = (rx + rw - x0) * invDx;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) return -1;
    }

    if (dy > -1e-8 && dy < 1e-8) {
        if (y0 < ry || y0 > ry + rh) return -1;
    } else {
        const invDy = 1 / dy;
        let t1 = (ry - y0) * invDy;
        let t2 = (ry + rh - y0) * invDy;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) return -1;
    }

    return tMin;
}

(function () {
    const lienzo = document.getElementById('gameCanvas');
    // alpha: false evita mezclar el canvas entero contra el fondo de la página cada frame
    const ctx = lienzo.getContext('2d', { alpha: false });

    function leerTamanoViewport() {
        const vv = window.visualViewport;
        return {
            width: Math.max(1, Math.round(vv ? vv.width : window.innerWidth)),
            height: Math.max(1, Math.round(vv ? vv.height : window.innerHeight))
        };
    }

    // Dimensiones lógicas en píxeles CSS (independientes de la escala interna de renderizado)
    const vista = leerTamanoViewport();

    // ============================================================
    // ESCALADO ADAPTATIVO DE RESOLUCIÓN Y PRESUPUESTO DE PARTÍCULAS
    // Mantiene 100% de nitidez nativa en equipos normales y reduce carga de
    // relleno/partículas suavemente solo si el hardware cae por debajo de 42 FPS.
    // ============================================================
    const NIVELES_ESCALA = [1.0, 0.85, 0.72, 0.60];
    const NIVELES_PARTICULAS = [1.0, 0.75, 0.5, 0.35];
    const NIVELES_MAX_PARTICULAS = [MAX_PARTICULAS, 120, 85, 60];
    let nivelCalidad = 0;
    let escalaBaseDPR = 1;
    let escalaRender = NIVELES_ESCALA[0];
    let escalaParticulas = NIVELES_PARTICULAS[0];
    let limiteParticulas = NIVELES_MAX_PARTICULAS[0];

    let emaFrameMs = 16.67;
    let tiempoBajoUmbralMs = 0;
    let tiempoSobreUmbralMs = 0;
    let cooldownEscaladoMs = 0;
    let framesCalentamiento = 25;

    let gradFondoMenuCache = null;
    let gradFondoMenuAlto = 0;

    function recalcularEscalaBase(esTactil) {
        const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
        escalaBaseDPR = esTactil ? Math.min(dpr, 1.5) : 1;
        escalaRender = escalaBaseDPR * NIVELES_ESCALA[nivelCalidad];
    }

    function aplicarTamanoCanvas() {
        const w = Math.max(1, Math.round(vista.width * escalaRender));
        const h = Math.max(1, Math.round(vista.height * escalaRender));
        if (lienzo.width !== w || lienzo.height !== h) {
            lienzo.width = w;
            lienzo.height = h;
        }
        gradFondoMenuCache = null;
    }

    function aplicarNivelCalidad(nuevoNivel) {
        nivelCalidad = nuevoNivel;
        escalaRender = escalaBaseDPR * NIVELES_ESCALA[nivelCalidad];
        escalaParticulas = NIVELES_PARTICULAS[nivelCalidad];
        limiteParticulas = NIVELES_MAX_PARTICULAS[nivelCalidad];
        for (let i = 0; i < entidades.length; i++) {
            entidades[i]._escalaParticulas = escalaParticulas;
        }
        aplicarTamanoCanvas();
    }

    function actualizarRendimientoAdaptativo(deltaMs) {
        if (framesCalentamiento > 0) {
            framesCalentamiento--;
            return;
        }
        if (deltaMs > 120) return; // Ignorar picos externos (cambio de pestaña, diálogo)

        emaFrameMs = emaFrameMs * 0.9 + deltaMs * 0.1;

        if (cooldownEscaladoMs > 0) {
            cooldownEscaladoMs -= deltaMs;
            return;
        }

        // Si cae por debajo de ~42 FPS sostenidos (23.8 ms/frame), bajar nivel de carga
        if (emaFrameMs > 23.8 && nivelCalidad < NIVELES_ESCALA.length - 1) {
            tiempoBajoUmbralMs += deltaMs;
            tiempoSobreUmbralMs = 0;
            if (tiempoBajoUmbralMs >= 1100) {
                tiempoBajoUmbralMs = 0;
                cooldownEscaladoMs = 2400;
                aplicarNivelCalidad(nivelCalidad + 1);
            }
        } else if (emaFrameMs < 17.5 && nivelCalidad > 0) {
            // Recuperar calidad solo tras rendimiento holgado sostenido (>57 FPS)
            tiempoSobreUmbralMs += deltaMs;
            tiempoBajoUmbralMs = 0;
            if (tiempoSobreUmbralMs >= 4200) {
                tiempoSobreUmbralMs = 0;
                cooldownEscaladoMs = 3000;
                aplicarNivelCalidad(nivelCalidad - 1);
            }
        } else {
            tiempoBajoUmbralMs = Math.max(0, tiempoBajoUmbralMs - deltaMs * 0.5);
            tiempoSobreUmbralMs = 0;
        }
    }

    aplicarTamanoCanvas();

    // ============================================================
    // CACHÉ DE VIÑETA DE CÁMARA LENTA (256x256 estirada = 20x más rápido)
    // ============================================================
    const canvasVineta = document.createElement('canvas');
    canvasVineta.width = 256;
    canvasVineta.height = 256;
    {
        const vctx = canvasVineta.getContext('2d');
        const g = vctx.createRadialGradient(128, 128, 58, 128, 128, 181);
        g.addColorStop(0, 'rgba(0, 12, 24, 0)');
        g.addColorStop(1, 'rgba(0, 6, 14, 0.46)');
        vctx.fillStyle = g;
        vctx.fillRect(0, 0, 256, 256);
    }

    const camara = new Camara();
    const input = new Input();
    audio.configurarCamara(camara, vista);

    let modoJuego = '1j';
    let configModo = obtenerConfigModo(modoJuego);
    let dificultadActual = 'medio';
    let claveMapaActual = '1j';
    let plataformas = crearPlataformas('1j');
    let capaPlataformas = obtenerCapaPlataformas('1j', plataformas);
    let capaPlataformasPrevias = null;
    let progresoTransicionMapa = 1;

    let entidades = [];
    let jugador = null;
    let jugador2 = null;
    let enemigo = null;
    const proyectiles = [];
    const particulas = [];

    let tiempoAnterior = performance.now();
    let tiempoFondoMenu = 0;
    let acumMenuMs = 0;
    let pestanaOculta = document.hidden;
    let escenaGameOverCongelada = false;
    let framesPostGameOver = 0;

    // Motas ambientales para el fondo vivo del menú principal
    const motasFondoMenu = Array.from({ length: 30 }, (_, idx) => ({
        x: ((idx * 173) % MAPA_ANCHO),
        y: 80 + ((idx * 97) % (MAPA_ALTO - 160)),
        tam: (1 + (idx % 3) * 0.7) * 2,
        velX: (idx % 2 === 0 ? 1 : -1) * (0.12 + (idx % 5) * 0.05),
        velY: -0.08 - (idx % 4) * 0.04,
        cian: idx % 3 === 0
    }));

    // Referencias DOM cacheadas una sola vez
    const pantallaInicio = document.getElementById('pantallaInicio');
    const pantallaGameOver = document.getElementById('pantallaGameOver');
    const textoResultado = document.getElementById('textoResultado');
    const textoPuntos = document.getElementById('textoPuntos');
    const tablaResultados = document.getElementById('tablaResultados');
    const resumenModo = document.getElementById('resumenModo');
    const botonJugar = document.getElementById('botonJugar');
    const botonInicio = document.getElementById('botonInicio');
    const botonAudio = document.getElementById('botonAudio');
    const p1MoverInfo = document.getElementById('p1MoverInfo');
    const p1SaltarInfo = document.getElementById('p1SaltarInfo');
    const p1ApuntarInfo = document.getElementById('p1ApuntarInfo');
    const p1DispararInfo = document.getElementById('p1DispararInfo');
    const p2MoverInfo = document.getElementById('p2MoverInfo');
    const p2SaltarInfo = document.getElementById('p2SaltarInfo');
    const p2ApuntarInfo = document.getElementById('p2ApuntarInfo');
    const p2DispararInfo = document.getElementById('p2DispararInfo');
    const selectorDif = document.getElementById('selectorDificultad');
    const controlesCols = document.getElementById('controlesColumnas');
    const contenedorJ2 = document.getElementById('contenedorJ2');
    const botonesModo = Array.from(document.querySelectorAll('.boton-modo'));
    const botonesDificultad = Array.from(document.querySelectorAll('.boton-dificultad'));

    const camaraLenta = {
        activa: false,
        tiempo: 0,
        pantallaMostrada: false,
        resultadoAudio: null
    };

    function obtenerEscalaTiempo() {
        if (!camaraLenta.activa) return 1;
        const progreso = Math.min(1, camaraLenta.tiempo / CAMARA_LENTA_RETARDO_GAMEOVER);
        return CAMARA_LENTA_ESCALA_MIN + (CAMARA_LENTA_ESCALA_FINAL - CAMARA_LENTA_ESCALA_MIN) * (progreso * progreso);
    }

    function aplicarTemaResultado(resultadoAudio) {
        pantallaGameOver.classList.remove('resultado-victoria', 'resultado-derrota', 'resultado-empate');
        if (resultadoAudio === 'victoria') {
            pantallaGameOver.classList.add('resultado-victoria');
        } else if (resultadoAudio === 'derrota') {
            pantallaGameOver.classList.add('resultado-derrota');
        } else if (resultadoAudio === 'empate') {
            pantallaGameOver.classList.add('resultado-empate');
        }
    }

    function mostrarBannerTactico({ titulo, subtitulo = '', colorAcento = '#00f6ff', duracion = 125, prioridad = 1 }) {
        const actual = estadoJuego.bannerTactico;
        if (actual && actual.vida > 25 && prioridad < actual.prioridad) return;
        estadoJuego.bannerTactico = {
            titulo,
            subtitulo,
            colorAcento,
            vida: duracion,
            vidaMax: duracion,
            prioridad
        };
    }

    function iniciarCamaraLenta(resultadoAudio) {
        estadoJuego.bannerTactico = null;
        if (controlesTactiles) {
            controlesTactiles.establecerVisible(false, false);
        }
        aplicarTemaResultado(resultadoAudio);
        camaraLenta.activa = true;
        camaraLenta.tiempo = 0;
        camaraLenta.pantallaMostrada = false;
        camaraLenta.resultadoAudio = resultadoAudio;
        escenaGameOverCongelada = false;
        framesPostGameOver = 0;
        audio.reproducirCamaraLenta();
    }

    function mostrarPantallaGameOver() {
        if (camaraLenta.pantallaMostrada) return;
        camaraLenta.pantallaMostrada = true;
        pantallaGameOver.style.display = 'flex';
        pantallaGameOver.scrollTop = 0;
        void pantallaGameOver.offsetWidth;
        pantallaGameOver.classList.add('visible');
        if (camaraLenta.resultadoAudio) {
            audio.reproducirFinPartida(camaraLenta.resultadoAudio);
        }
    }

    function resetearCamaraLenta() {
        camaraLenta.activa = false;
        camaraLenta.tiempo = 0;
        camaraLenta.pantallaMostrada = false;
        camaraLenta.resultadoAudio = null;
        escenaGameOverCongelada = false;
        framesPostGameOver = 0;
        pantallaGameOver.classList.remove('visible', 'resultado-victoria', 'resultado-derrota', 'resultado-empate');
        pantallaGameOver.style.display = 'none';
    }

    function dibujarCapaPlataformasVisible(capa, camX, camY, vistaAncho, vistaAlto) {
        const sx = Math.max(0, Math.floor(camX));
        const sy = Math.max(0, Math.floor(camY));
        const sxFin = Math.min(MAPA_ANCHO, Math.ceil(camX + vistaAncho));
        const syFin = Math.min(MAPA_ALTO, Math.ceil(camY + vistaAlto));
        const sw = sxFin - sx;
        const sh = syFin - sy;
        if (sw > 0 && sh > 0) {
            ctx.drawImage(capa, sx, sy, sw, sh, sx, sy, sw, sh);
        }
    }

    function dibujarFondoMenuVivo(dt) {
        tiempoFondoMenu += dt * (1 / 60);

        const anchoVistaBase = vista.width;
        const altoVistaBase = vista.height;
        if (anchoVistaBase <= 0 || altoVistaBase <= 0) return;

        ctx.setTransform(escalaRender, 0, 0, escalaRender, 0, 0);

        // Degradado de fondo cacheado por altura
        if (!gradFondoMenuCache || gradFondoMenuAlto !== altoVistaBase) {
            gradFondoMenuAlto = altoVistaBase;
            const g = ctx.createLinearGradient(0, 0, 0, altoVistaBase);
            g.addColorStop(0, '#131f2e');
            g.addColorStop(0.6, '#1c2d40');
            g.addColorStop(1, '#121c29');
            gradFondoMenuCache = g;
        }
        ctx.fillStyle = gradFondoMenuCache;
        ctx.fillRect(0, 0, anchoVistaBase, altoVistaBase);

        const zoomMenu = Math.max(0.62, Math.min(1, altoVistaBase / (MAPA_ALTO * 0.96)));
        const vistaAncho = anchoVistaBase / zoomMenu;
        const vistaAlto = altoVistaBase / zoomMenu;
        const recorridoMaxX = Math.max(0, MAPA_ANCHO - vistaAncho);
        const progresoPan = (Math.sin(tiempoFondoMenu * 0.14) + 1) * 0.5;
        const camX = recorridoMaxX > 0 ? recorridoMaxX * progresoPan : (MAPA_ANCHO - vistaAncho) * 0.5;
        const camY = vistaAlto >= MAPA_ALTO
            ? MAPA_ALTO - vistaAlto
            : (MAPA_ALTO - vistaAlto) * 0.85;

        ctx.save();
        ctx.scale(zoomMenu, zoomMenu);
        ctx.translate(-camX, -camY);

        // Pilares estructurales lejanos (solo los visibles en viewport)
        ctx.fillStyle = 'rgba(9, 15, 24, 0.34)';
        const visMinX = camX - 40;
        const visMaxX = camX + vistaAncho + 40;
        for (let px = 140; px < MAPA_ANCHO; px += 340) {
            if (px >= visMinX && px <= visMaxX) {
                ctx.fillRect(px, 0, 38, MAPA_ALTO - 50);
            }
        }

        // Plataformas pre-renderizadas (1 solo drawImage recortado al viewport)
        if (progresoTransicionMapa < 1 && capaPlataformasPrevias) {
            progresoTransicionMapa = Math.min(1, progresoTransicionMapa + 0.055 * dt);
            const t = progresoTransicionMapa * progresoTransicionMapa * (3 - 2 * progresoTransicionMapa);

            ctx.globalAlpha = 1 - t;
            dibujarCapaPlataformasVisible(capaPlataformasPrevias, camX, camY, vistaAncho, vistaAlto);
            ctx.globalAlpha = t;
            dibujarCapaPlataformasVisible(capaPlataformas, camX, camY, vistaAncho, vistaAlto);
            ctx.globalAlpha = 1;

            if (progresoTransicionMapa >= 1) {
                capaPlataformasPrevias = null;
            }
        } else {
            dibujarCapaPlataformasVisible(capaPlataformas, camX, camY, vistaAncho, vistaAlto);
        }

        // Muros laterales de la arena
        ctx.fillStyle = '#25313d';
        if (camX < 4) ctx.fillRect(-MARGEN_BORDE_CAMARA, 0, MARGEN_BORDE_CAMARA, MAPA_ALTO);
        if (camX + vistaAncho > MAPA_ANCHO - 4) ctx.fillRect(MAPA_ANCHO, 0, MARGEN_BORDE_CAMARA, MAPA_ALTO);

        // Motas ambientales agrupadas por color con fillRect (mucho más rápido que 30 arc)
        for (let i = 0; i < motasFondoMenu.length; i++) {
            const m = motasFondoMenu[i];
            m.x += m.velX * dt;
            m.y += m.velY * dt;
            if (m.x < 0) m.x = MAPA_ANCHO;
            else if (m.x > MAPA_ANCHO) m.x = 0;
            if (m.y < 40) m.y = MAPA_ALTO - 70;
        }

        ctx.fillStyle = 'rgba(60, 225, 255, 0.22)';
        for (let i = 0; i < motasFondoMenu.length; i++) {
            const m = motasFondoMenu[i];
            if (m.cian && m.x >= visMinX && m.x <= visMaxX) {
                ctx.fillRect(m.x, m.y, m.tam, m.tam);
            }
        }
        ctx.fillStyle = 'rgba(240, 140, 60, 0.16)';
        for (let i = 0; i < motasFondoMenu.length; i++) {
            const m = motasFondoMenu[i];
            if (!m.cian && m.x >= visMinX && m.x <= visMaxX) {
                ctx.fillRect(m.x, m.y, m.tam, m.tam);
            }
        }

        ctx.restore();
    }

    function dibujarEfectoCamaraLenta() {
        if (!camaraLenta.activa || vista.width <= 0 || vista.height <= 0) return;

        const intensidad = Math.min(1, camaraLenta.tiempo / 16);

        ctx.globalAlpha = intensidad;
        ctx.drawImage(canvasVineta, 0, 0, vista.width, vista.height);
        ctx.globalAlpha = 1;

        const duracionDestello = 14;
        if (camaraLenta.tiempo < duracionDestello) {
            const alfaDestello = (1 - camaraLenta.tiempo / duracionDestello) * 0.18;
            ctx.fillStyle = `rgba(190, 245, 255, ${alfaDestello.toFixed(3)})`;
            ctx.fillRect(0, 0, vista.width, vista.height);
        }
    }

    let controlesTactiles = null;

    function actualizarTextoControles() {
        const esTactil = controlesTactiles ? controlesTactiles.estaActivo() : false;
        const esLocal2J = configModo.esLocal2J;

        if (esTactil) {
            if (p1MoverInfo) p1MoverInfo.innerText = esLocal2J ? 'Joystick azul izq.' : 'Joystick izq.';
            if (p1SaltarInfo) p1SaltarInfo.innerText = esLocal2J ? 'Botón ▲ / Arriba' : 'Botón ▲ / Arriba';
            if (p1ApuntarInfo) p1ApuntarInfo.innerText = esLocal2J ? 'Joystick azul der.' : 'Joystick der. / Tocar';
            if (p1DispararInfo) p1DispararInfo.innerText = 'Automático al apuntar';

            if (p2MoverInfo) p2MoverInfo.innerText = 'Joystick rojo izq.';
            if (p2SaltarInfo) p2SaltarInfo.innerText = 'Botón ▲ / Arriba';
            if (p2ApuntarInfo) p2ApuntarInfo.innerText = 'Joystick rojo der.';
            if (p2DispararInfo) p2DispararInfo.innerText = 'Automático al apuntar';
        } else {
            if (p1MoverInfo) p1MoverInfo.innerText = '[A] [D]';
            if (p1SaltarInfo) p1SaltarInfo.innerText = '[W]';
            if (p1ApuntarInfo) p1ApuntarInfo.innerText = esLocal2J ? '[Q] / [E]' : 'Ratón';
            if (p1DispararInfo) p1DispararInfo.innerText = esLocal2J ? '[S]' : 'Clic izquierdo';

            if (p2MoverInfo) p2MoverInfo.innerText = '[J] [L]';
            if (p2SaltarInfo) p2SaltarInfo.innerText = '[I]';
            if (p2ApuntarInfo) p2ApuntarInfo.innerText = '[U] / [O]';
            if (p2DispararInfo) p2DispararInfo.innerText = '[K]';
        }
    }

    function actualizarBotonAudio() {
        const silenciado = audio.silenciado;
        const esTactil = controlesTactiles ? controlesTactiles.estaActivo() : false;
        if (botonAudio) {
            botonAudio.classList.toggle('silenciado', silenciado);
            botonAudio.setAttribute('aria-pressed', String(silenciado));
            botonAudio.setAttribute('aria-label', silenciado ? 'Activar sonido' : 'Silenciar sonido');
            if (esTactil) {
                botonAudio.innerText = silenciado ? '🔇 Silencio' : '🔊 Sonido';
            } else {
                botonAudio.innerText = silenciado ? '🔇 Sonido [M]' : '🔊 Sonido [M]';
            }
        }
        if (controlesTactiles) {
            controlesTactiles.actualizarEstadoAudio(silenciado);
        }
    }
    actualizarBotonAudio();

    function actualizarResumenModo() {
        if (resumenModo) {
            resumenModo.innerText = configModo.descripcion;
        }
    }
    actualizarResumenModo();

    function ordenarClasificacion(lista) {
        return [...lista].sort((a, b) => {
            if (b.bajas !== a.bajas) return b.bajas - a.bajas;
            if (a.muertes !== b.muertes) return a.muertes - b.muertes;
            if (a.esHumano !== b.esHumano) return a.esHumano ? -1 : 1;
            return a.nombre.localeCompare(b.nombre);
        });
    }

    function renderizarTablaResultados() {
        if (!tablaResultados) return;
        tablaResultados.innerHTML = '';

        if (configModo.tipo !== 'equipos' && configModo.tipo !== 'ffa') {
            tablaResultados.classList.remove('visible');
            return;
        }

        const ordenados = ordenarClasificacion(entidades);
        const frag = document.createDocumentFragment();
        const encabezado = document.createElement('div');
        encabezado.className = 'fila-resultado cabecera';
        encabezado.innerHTML = '<span>#</span><span>Combatiente</span><span>Bajas</span><span>Muertes</span>';
        frag.appendChild(encabezado);

        ordenados.forEach((ent, idx) => {
            const fila = document.createElement('div');
            fila.className = 'fila-resultado' + (ent.esHumano ? ' jugador-local' : '');

            const colPuesto = document.createElement('span');
            colPuesto.textContent = `#${idx + 1}`;

            const colNombre = document.createElement('span');
            colNombre.className = 'nombre-combatiente';
            const punto = document.createElement('i');
            punto.className = 'color-combatiente';
            punto.style.backgroundColor = ent.colorBase;
            colNombre.appendChild(punto);
            colNombre.appendChild(document.createTextNode(ent.nombre));

            const colBajas = document.createElement('span');
            colBajas.className = 'bajas-valor';
            colBajas.textContent = String(ent.bajas);

            const colMuertes = document.createElement('span');
            colMuertes.textContent = String(ent.muertes);

            fila.append(colPuesto, colNombre, colBajas, colMuertes);
            frag.appendChild(fila);
        });

        tablaResultados.appendChild(frag);
        tablaResultados.classList.add('visible');
    }

    function comprobarGameOver() {
        if (estadoJuego.pantalla !== 'jugando') return;
        const limite = configModo.limiteBajas;

        if (configModo.tipo === 'local2j') {
            const b1 = estadoJuego.bajas.jugador;
            const b2 = estadoJuego.bajas.jugador2;
            if (b1 >= limite || b2 >= limite) {
                estadoJuego.pantalla = 'gameover';
                let resultadoAudio;
                if (b1 >= limite && b2 >= limite) {
                    textoResultado.innerText = '¡EMPATE!';
                    resultadoAudio = 'empate';
                } else {
                    textoResultado.innerText = b1 >= limite ? '¡JUGADOR 1 GANA!' : '¡JUGADOR 2 GANA!';
                    resultadoAudio = 'victoria';
                }
                textoPuntos.innerText = `Jugador 1: ${b1}  |  Jugador 2: ${b2}`;
                renderizarTablaResultados();
                iniciarCamaraLenta(resultadoAudio);
            }
            return;
        }

        if (configModo.tipo === 'duelo') {
            const bj = estadoJuego.bajas.jugador;
            const be = estadoJuego.bajas.enemigo;
            if (bj >= limite || be >= limite) {
                estadoJuego.pantalla = 'gameover';
                let resultadoAudio;
                if (bj >= limite && be >= limite) {
                    textoResultado.innerText = '¡EMPATE!';
                    resultadoAudio = 'empate';
                } else {
                    const victoria = bj >= limite;
                    textoResultado.innerText = victoria ? '¡VICTORIA!' : 'DERROTA';
                    resultadoAudio = victoria ? 'victoria' : 'derrota';
                }
                textoPuntos.innerText = `Jugador 1: ${bj}  |  BOT: ${be}`;
                renderizarTablaResultados();
                iniciarCamaraLenta(resultadoAudio);
            }
            return;
        }

        if (configModo.tipo === 'equipos') {
            const bAzul = estadoJuego.bajasEquipos.azul;
            const bRojo = estadoJuego.bajasEquipos.rojo;
            if (bAzul >= limite || bRojo >= limite) {
                estadoJuego.pantalla = 'gameover';
                let resultadoAudio;
                if (bAzul >= limite && bRojo >= limite) {
                    textoResultado.innerText = '¡EMPATE!';
                    resultadoAudio = 'empate';
                } else if (bAzul >= limite) {
                    textoResultado.innerText = '¡EQUIPO AZUL GANA!';
                    resultadoAudio = 'victoria';
                } else {
                    textoResultado.innerText = '¡EQUIPO ROJO GANA!';
                    resultadoAudio = 'derrota';
                }
                textoPuntos.innerText = `AZUL: ${bAzul}  |  ROJO: ${bRojo}`;
                renderizarTablaResultados();
                iniciarCamaraLenta(resultadoAudio);
            }
            return;
        }

        if (configModo.tipo === 'ffa') {
            const ganadores = entidades.filter(ent => ent.bajas >= limite);
            if (ganadores.length > 0) {
                estadoJuego.pantalla = 'gameover';
                let resultadoAudio;
                if (ganadores.length > 1) {
                    textoResultado.innerText = '¡EMPATE!';
                    resultadoAudio = 'empate';
                } else if (ganadores[0] === jugador) {
                    textoResultado.innerText = '¡VICTORIA!';
                    resultadoAudio = 'victoria';
                } else {
                    textoResultado.innerText = `¡${ganadores[0].nombre} GANA!`;
                    resultadoAudio = 'derrota';
                }
                textoPuntos.innerText = 'Jugador 1';
                renderizarTablaResultados();
                iniciarCamaraLenta(resultadoAudio);
            }
        }
    }

    function alMorir(asesino, victima) {
        if (estadoJuego.pantalla !== 'jugando') return;

        if (asesino && victima && asesino.esEnemigo(victima)) {
            asesino.bajas++;

            if (configModo.tipo === 'local2j') {
                if (asesino === jugador) estadoJuego.bajas.jugador++;
                else if (asesino === jugador2) estadoJuego.bajas.jugador2++;
            } else if (configModo.tipo === 'duelo') {
                if (asesino === jugador) estadoJuego.bajas.jugador++;
                else if (asesino === enemigo) estadoJuego.bajas.enemigo++;
            } else if (configModo.tipo === 'equipos') {
                if (asesino.equipo === 'azul') estadoJuego.bajasEquipos.azul++;
                else if (asesino.equipo === 'rojo') estadoJuego.bajasEquipos.rojo++;
            }

            if (configModo.tipo === 'equipos' || configModo.tipo === 'ffa') {
                estadoJuego.killFeed.push({
                    asesinoNombre: asesino.nombre,
                    asesinoColor: asesino.colorBase,
                    victimaNombre: victima.nombre,
                    victimaColor: victima.colorBase,
                    vida: 210
                });
                if (estadoJuego.killFeed.length > 6) {
                    estadoJuego.killFeed.shift();
                }
            }

            if (configModo.tipo === 'local2j') {
                mostrarBannerTactico({
                    titulo: `BAJA DE ${asesino.nombre.toUpperCase()}`,
                    subtitulo: `${asesino.nombre} eliminó a ${victima.nombre}`,
                    colorAcento: asesino.colorBase,
                    duracion: 95,
                    prioridad: 1
                });
            } else if (asesino === jugador) {
                if (estadoJuego.rachaP1.tiempoRestante > 0) {
                    estadoJuego.rachaP1.cantidad++;
                } else {
                    estadoJuego.rachaP1.cantidad = 1;
                }
                estadoJuego.rachaP1.tiempoRestante = 260;

                const n = estadoJuego.rachaP1.cantidad;
                let titulo = 'ELIMINACIÓN';
                let colorAcento = '#00f6ff';
                if (n === 2) {
                    titulo = 'DOBLE BAJA';
                    colorAcento = '#f1c40f';
                } else if (n === 3) {
                    titulo = 'TRIPLE BAJA';
                    colorAcento = '#ff7b29';
                } else if (n >= 4) {
                    titulo = `IMPARABLE ×${n}`;
                    colorAcento = '#ff4d4d';
                }
                mostrarBannerTactico({
                    titulo,
                    subtitulo: `Eliminó a ${victima.nombre}`,
                    colorAcento,
                    duracion: n >= 2 ? 120 : 90,
                    prioridad: n >= 2 ? 2 : 1
                });
            }

            const umbral = configModo.limiteBajas - 1;
            if (umbral >= 1) {
                const avisado = estadoJuego.puntoPartidaAnunciado;
                if (configModo.tipo === 'duelo') {
                    if (estadoJuego.bajas.jugador === umbral && !avisado.jugador) {
                        avisado.jugador = true;
                        mostrarBannerTactico({ titulo: 'PUNTO DE PARTIDA', subtitulo: 'JUGADOR 1 A 1 BAJA DE LA VICTORIA', colorAcento: '#00f6ff', duracion: 145, prioridad: 3 });
                    } else if (estadoJuego.bajas.enemigo === umbral && !avisado.enemigo) {
                        avisado.enemigo = true;
                        mostrarBannerTactico({ titulo: '¡ALERTA CRÍTICA!', subtitulo: 'BOT A 1 BAJA DE GANAR', colorAcento: '#ff4d4d', duracion: 145, prioridad: 3 });
                    }
                } else if (configModo.tipo === 'local2j') {
                    if (estadoJuego.bajas.jugador === umbral && !avisado.jugador) {
                        avisado.jugador = true;
                        mostrarBannerTactico({ titulo: 'PUNTO DE PARTIDA', subtitulo: 'JUGADOR 1 A 1 BAJA DE LA VICTORIA', colorAcento: '#3498db', duracion: 145, prioridad: 3 });
                    } else if (estadoJuego.bajas.jugador2 === umbral && !avisado.jugador2) {
                        avisado.jugador2 = true;
                        mostrarBannerTactico({ titulo: 'PUNTO DE PARTIDA', subtitulo: 'JUGADOR 2 A 1 BAJA DE LA VICTORIA', colorAcento: '#e74c3c', duracion: 145, prioridad: 3 });
                    }
                } else if (configModo.tipo === 'equipos') {
                    if (estadoJuego.bajasEquipos.azul === umbral && !avisado.azul) {
                        avisado.azul = true;
                        mostrarBannerTactico({ titulo: 'PUNTO DE PARTIDA', subtitulo: 'EQUIPO AZUL A 1 BAJA DE GANAR', colorAcento: '#3498db', duracion: 145, prioridad: 3 });
                    } else if (estadoJuego.bajasEquipos.rojo === umbral && !avisado.rojo) {
                        avisado.rojo = true;
                        mostrarBannerTactico({ titulo: '¡ALERTA CRÍTICA!', subtitulo: 'EQUIPO ROJO A 1 BAJA DE GANAR', colorAcento: '#ff4d4d', duracion: 145, prioridad: 3 });
                    }
                } else if (configModo.tipo === 'ffa') {
                    if (asesino.bajas === umbral && !avisado[asesino.id]) {
                        avisado[asesino.id] = true;
                        const esP1 = asesino === jugador;
                        mostrarBannerTactico({
                            titulo: esP1 ? 'PUNTO DE PARTIDA' : '¡ALERTA CRÍTICA!',
                            subtitulo: esP1 ? 'JUGADOR 1 A 1 BAJA DE LA VICTORIA' : `${asesino.nombre} A 1 BAJA DE GANAR`,
                            colorAcento: esP1 ? '#00f6ff' : '#ff4d4d',
                            duracion: 145,
                            prioridad: 3
                        });
                    }
                }
            }
        }

        comprobarGameOver();
    }

    const refsJugadores = {
        get jugador() { return jugador; },
        get jugador2() { return jugador2; }
    };

    input.configurarEventos(estadoJuego, camara, lienzo, refsJugadores);

    function actualizarCamaraJuego() {
        const reservaInferior = controlesTactiles ? controlesTactiles.obtenerReservaInferior(vista) : 0;
        const esTactil = controlesTactiles ? controlesTactiles.estaActivo() : false;
        camara.actualizar(jugador, jugador2, vista, modoJuego, { reservaInferior, esTactil });
    }

    controlesTactiles = new ControlesTactiles({
        input,
        estadoJuego,
        lienzo,
        refs: refsJugadores,
        onCambioModoTactil: (esTactil) => {
            recalcularEscalaBase(esTactil);
            aplicarTamanoCanvas();
            actualizarTextoControles();
            actualizarBotonAudio();
            if (estadoJuego.pantalla === 'jugando') {
                actualizarCamaraJuego();
            } else if (estadoJuego.pantalla === 'inicio') {
                dibujarFondoMenuVivo(0);
            }
        },
        onMenu: () => {
            audio.desbloquear();
            audio.reproducirClicUI();
            volverAlInicio();
        },
        onAudio: () => {
            audio.alternarSilencio();
            actualizarBotonAudio();
            if (!audio.silenciado) {
                audio.reproducirClicUI();
            }
        }
    });

    recalcularEscalaBase(controlesTactiles.estaActivo());
    aplicarTamanoCanvas();
    actualizarTextoControles();
    actualizarBotonAudio();

    function crearReferenciasBot() {
        return {
            get jugador() { return jugador; },
            proyectiles: proyectiles,
            get dificultadActual() { return dificultadActual; }
        };
    }

    function crearJugador1(x, y, color, usarRaton, equipo = null) {
        return new Jugador({
            id: 'p1',
            nombre: 'Jugador 1',
            equipo,
            x,
            y,
            ancho: 40,
            alto: 60,
            color,
            salud: 100,
            listaProyectiles: proyectiles,
            listaParticulas: particulas
        }, usarRaton, {
            teclasP1: input.teclasP1,
            teclasRotacionP1: input.teclasRotacionP1,
            raton: input.raton,
            tactilP1: input.tactilP1,
            actualizarCamara: usarRaton ? actualizarCamaraJuego : null
        });
    }

    function reiniciarJuego() {
        configModo = obtenerConfigModo(modoJuego);
        estadoJuego.modo = modoJuego;
        estadoJuego.limiteBajas = configModo.limiteBajas;
        estadoJuego.bajas.jugador = 0;
        estadoJuego.bajas.enemigo = 0;
        estadoJuego.bajas.jugador2 = 0;
        estadoJuego.bajasEquipos.azul = 0;
        estadoJuego.bajasEquipos.rojo = 0;
        estadoJuego.killFeed = [];
        estadoJuego.bannerTactico = null;
        estadoJuego.rachaP1 = { cantidad: 0, tiempoRestante: 0 };
        estadoJuego.puntoPartidaAnunciado = {};
        resetearHUD();

        claveMapaActual = modoJuego === '2j' ? '2j' : '1j';
        plataformas = crearPlataformas(modoJuego);
        capaPlataformas = obtenerCapaPlataformas(claveMapaActual, plataformas);
        const spawnsActuales = obtenerPuntosDeReaparicion(modoJuego);

        entidades = [];
        jugador = null;
        jugador2 = null;
        enemigo = null;

        if (configModo.tipo === 'local2j') {
            jugador = crearJugador1(200, 380, '#3498db', false, null);
            jugador2 = new Jugador2({
                id: 'p2',
                nombre: 'Jugador 2',
                x: MAPA_ANCHO - 200 - 40,
                y: 380,
                ancho: 40,
                alto: 60,
                color: '#e74c3c',
                salud: 100,
                listaProyectiles: proyectiles,
                listaParticulas: particulas
            }, {
                teclasP2: input.teclasP2,
                teclasRotacionP2: input.teclasRotacionP2,
                tactilP2: input.tactilP2
            });
            entidades = [jugador, jugador2];
        } else if (configModo.tipo === 'duelo') {
            jugador = crearJugador1(200, 380, '#3498db', true, null);
            enemigo = new Enemigo({
                id: 'bot1',
                nombre: 'BOT',
                x: MAPA_ANCHO - 150,
                y: 380,
                ancho: 40,
                alto: 60,
                color: '#e74c3c',
                salud: 100,
                listaProyectiles: proyectiles,
                listaParticulas: particulas
            }, crearReferenciasBot());
            entidades = [jugador, enemigo];
        } else if (configModo.tipo === 'equipos') {
            const spawnsInit = obtenerSpawnsInicialesEquipos(configModo.tamEquipo);
            jugador = crearJugador1(spawnsInit.azul[0].x, spawnsInit.azul[0].y, COLORES_EQUIPO_AZUL[0], true, 'azul');
            jugador.colorProyectil = '#fff8b0';
            entidades.push(jugador);

            for (let i = 1; i < configModo.tamEquipo; i++) {
                const pos = spawnsInit.azul[i];
                const botAliado = new Enemigo({
                    id: `azul_${i + 1}`,
                    nombre: `AZUL ${i + 1}`,
                    equipo: 'azul',
                    x: pos.x,
                    y: pos.y,
                    ancho: 40,
                    alto: 60,
                    color: COLORES_EQUIPO_AZUL[i % COLORES_EQUIPO_AZUL.length],
                    salud: 100,
                    listaProyectiles: proyectiles,
                    listaParticulas: particulas,
                    tonoArma: 0.92,
                    rangoDeVision: 780,
                    rangoDeAtaque: 460
                }, crearReferenciasBot());
                botAliado.colorProyectil = '#fff8b0';
                entidades.push(botAliado);
            }

            for (let i = 0; i < configModo.tamEquipo; i++) {
                const pos = spawnsInit.rojo[i];
                const botEnemigo = new Enemigo({
                    id: `rojo_${i + 1}`,
                    nombre: `ROJO ${i + 1}`,
                    equipo: 'rojo',
                    x: pos.x,
                    y: pos.y,
                    ancho: 40,
                    alto: 60,
                    color: COLORES_EQUIPO_ROJO[i % COLORES_EQUIPO_ROJO.length],
                    salud: 100,
                    listaProyectiles: proyectiles,
                    listaParticulas: particulas,
                    tonoArma: 0.82,
                    rangoDeVision: 780,
                    rangoDeAtaque: 460
                }, crearReferenciasBot());
                botEnemigo.colorProyectil = '#fff8b0';
                entidades.push(botEnemigo);
            }
        } else if (configModo.tipo === 'ffa') {
            const spawnsInit = obtenerSpawnsInicialesFFA(configModo.total);
            jugador = crearJugador1(spawnsInit[0].x, spawnsInit[0].y, COLORES_FFA[0], true, null);
            jugador.colorProyectil = '#fff8b0';
            entidades.push(jugador);

            for (let i = 1; i < configModo.total; i++) {
                const pos = spawnsInit[i];
                const bot = new Enemigo({
                    id: `bot_${i}`,
                    nombre: `BOT ${i}`,
                    equipo: null,
                    x: pos.x,
                    y: pos.y,
                    ancho: 40,
                    alto: 60,
                    color: COLORES_FFA[i % COLORES_FFA.length],
                    salud: 100,
                    listaProyectiles: proyectiles,
                    listaParticulas: particulas,
                    tonoArma: 0.84,
                    rangoDeVision: 780,
                    rangoDeAtaque: 460
                }, crearReferenciasBot());
                bot.colorProyectil = '#fff8b0';
                entidades.push(bot);
            }
        }

        for (let i = 0; i < entidades.length; i++) {
            const ent = entidades[i];
            ent.puntosDeReaparicion = spawnsActuales;
            ent.callbackMuerte = alMorir;
            ent.todasLasEntidades = entidades;
            ent.objetivos = entidades.filter(otra => ent.esEnemigo(otra));
            ent._escalaParticulas = escalaParticulas;
        }

        Proyectil.limpiarLista(proyectiles);
        Particula.limpiarLista(particulas);
        resetearCamaraLenta();
        tiempoAnterior = performance.now();
        framesCalentamiento = 25;
        input.resetear();
        if (controlesTactiles) {
            controlesTactiles.resetear();
            controlesTactiles.establecerVisible(true, configModo.esLocal2J);
        }
        actualizarCamaraJuego();
    }

    /**
     * Actualización continua exacta (Swept AABB) con Object Pool y swap-and-pop.
     * Elimina el sub-stepping múltiple manteniendo cero tunneling a cualquier FPS.
     */
    function actualizarProyectiles(dtSim, permitirDañoEntidades) {
        const cantChispasPlat = Math.max(1, Math.round(5 * escalaParticulas));
        const cantChispasEnt = Math.max(1, Math.round(4 * escalaParticulas));
        const numPlats = plataformas.length;
        const numEnts = entidades.length;

        let i = proyectiles.length - 1;
        while (i >= 0) {
            const p = proyectiles[i];
            const x0 = p.posicion.x;
            const y0 = p.posicion.y;
            const dx = p.velocidad.x * dtSim;
            const dy = p.velocidad.y * dtSim;
            const x1 = x0 + dx;
            const y1 = y0 + dy;
            const r = p.radio;
            const r2 = r * 2;

            // 1. Tiempo de salida del mapa (si sale en este frame)
            let tBorde = 2;
            if (x1 < 0 || x1 > MAPA_ANCHO || y1 < 0 || y1 > MAPA_ALTO) {
                if (x0 < 0 || x0 > MAPA_ANCHO || y0 < 0 || y0 > MAPA_ALTO) {
                    tBorde = 0;
                } else {
                    if (dx < 0 && x1 < 0) tBorde = Math.min(tBorde, (0 - x0) / dx);
                    else if (dx > 0 && x1 > MAPA_ANCHO) tBorde = Math.min(tBorde, (MAPA_ANCHO - x0) / dx);
                    if (dy < 0 && y1 < 0) tBorde = Math.min(tBorde, (0 - y0) / dy);
                    else if (dy > 0 && y1 > MAPA_ALTO) tBorde = Math.min(tBorde, (MAPA_ALTO - y0) / dy);
                }
            }

            // Caja envolvente barrida del proyectil para descarte rápido O(1)
            const minX = (x0 < x1 ? x0 : x1) - r;
            const maxX = (x0 > x1 ? x0 : x1) + r;
            const minY = (y0 < y1 ? y0 : y1) - r;
            const maxY = (y0 > y1 ? y0 : y1) + r;

            // 2. Impacto más temprano contra plataformas
            let tPlat = 2;
            for (let j = 0; j < numPlats; j++) {
                const plat = plataformas[j];
                const px = plat.posicion.x;
                const py = plat.posicion.y;
                if (maxX <= px || minX >= px + plat.ancho || maxY <= py || minY >= py + plat.alto) {
                    continue;
                }
                const t = tiempoInterseccionSegmentoAABB(x0, y0, dx, dy, px - r, py - r, plat.ancho + r2, plat.alto + r2);
                if (t >= 0 && t < tPlat) {
                    tPlat = t;
                    if (t === 0) break;
                }
            }

            // 3. Impacto más temprano contra entidades enemigas
            let tEnt = 2;
            let entImpactada = null;
            if (permitirDañoEntidades) {
                const prop = p.propietario;
                for (let j = 0; j < numEnts; j++) {
                    const ent = entidades[j];
                    if (!ent || ent === prop || ent.muerto || ent.tiempoInvulnerabilidad > 0) continue;
                    if (prop && !prop.esEnemigo(ent)) continue;

                    const ex = ent.posicion.x;
                    const ey = ent.posicion.y;
                    if (maxX <= ex || minX >= ex + ent.ancho || maxY <= ey || minY >= ey + ent.alto) {
                        continue;
                    }
                    const t = tiempoInterseccionSegmentoAABB(x0, y0, dx, dy, ex - r, ey - r, ent.ancho + r2, ent.alto + r2);
                    if (t >= 0 && t < tEnt) {
                        tEnt = t;
                        entImpactada = ent;
                        if (t === 0) break;
                    }
                }
            }

            // Resolver el primer evento cronológico a lo largo de la trayectoria
            const tMin = tBorde <= tPlat ? (tBorde <= tEnt ? tBorde : tEnt) : (tPlat <= tEnt ? tPlat : tEnt);

            if (tMin <= 1) {
                // Eliminar proyectil con swap-and-pop (O(1)) y devolver al pool
                const ultimo = proyectiles.pop();
                if (i < proyectiles.length) {
                    proyectiles[i] = ultimo;
                }

                if (tMin === tBorde && tBorde <= tPlat && tBorde <= tEnt) {
                    Proyectil.liberar(p);
                } else if (tPlat <= tEnt) {
                    const hx = x0 + dx * tPlat;
                    const hy = y0 + dy * tPlat;
                    audio.reproducirImpactoPlataforma(hx);
                    for (let k = 0; k < cantChispasPlat; k++) {
                        Particula.crear(particulas, hx, hy, Math.random() * 2, 'white', limiteParticulas);
                    }
                    Proyectil.liberar(p);
                } else if (entImpactada) {
                    const hx = x0 + dx * tEnt;
                    const hy = y0 + dy * tEnt;
                    for (let k = 0; k < cantChispasEnt; k++) {
                        Particula.crear(particulas, hx, hy, Math.random() * 2 + 1, entImpactada.colorBase, limiteParticulas);
                    }
                    const daño = p.daño;
                    const prop = p.propietario;
                    Proyectil.liberar(p);
                    entImpactada.recibirDaño(daño, prop);
                } else {
                    Proyectil.liberar(p);
                }

                if (permitirDañoEntidades && estadoJuego.pantalla !== 'jugando') {
                    break;
                }
            } else {
                p.posicion.x = x1;
                p.posicion.y = y1;
            }

            i--;
        }
    }

    function renderizarEscenaJuego(dtParticulas, dtHud) {
        ctx.setTransform(escalaRender, 0, 0, escalaRender, 0, 0);

        ctx.fillStyle = '#2c3e50';
        ctx.fillRect(0, 0, vista.width, vista.height);

        const zoom = camara.zoom;
        const camX = camara.x;
        const camY = camara.y;
        const vistaAnchoMundo = vista.width / zoom;
        const vistaAltoMundo = vista.height / zoom;
        const visMinX = camX - 75;
        const visMaxX = camX + vistaAnchoMundo + 75;
        const visMinY = camY - 75;
        const visMaxY = camY + vistaAltoMundo + 75;

        ctx.save();
        ctx.scale(zoom, zoom);
        ctx.translate(-camX, -camY);

        const techoMuro = Math.min(0, camY);
        const altoMuro = MAPA_ALTO - techoMuro;

        // Solo aplicar clip horizontal si los bordes laterales del mapa son visibles en cámara
        const necesitaClipBorde = camX < 10 || (camX + vistaAnchoMundo) > MAPA_ANCHO - 10;
        if (necesitaClipBorde) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, techoMuro - 100, MAPA_ANCHO, altoMuro + 200);
            ctx.clip();
        }

        // Entidades con viewport culling (no dibujar bots fuera de cámara)
        for (let i = 0, len = entidades.length; i < len; i++) {
            const ent = entidades[i];
            if (ent.muerto) continue;
            const ex = ent.posicion.x;
            const ey = ent.posicion.y;
            if (ex + ent.ancho < visMinX || ex > visMaxX || ey + ent.alto < visMinY || ey > visMaxY) {
                continue;
            }
            ent.dibujar(ctx);
        }

        if (necesitaClipBorde) {
            ctx.restore();
        }

        // Plataformas: 1 solo drawImage recortado al viewport
        dibujarCapaPlataformasVisible(capaPlataformas, camX, camY, vistaAnchoMundo, vistaAltoMundo);

        // Panel táctico inferior en orientación vertical cuando la cámara eleva el suelo sobre los controles
        if (camY + vistaAltoMundo > MAPA_ALTO + 1) {
            ctx.fillStyle = '#111b27';
            ctx.fillRect(camX - 16, MAPA_ALTO, vistaAnchoMundo + 32, (camY + vistaAltoMundo - MAPA_ALTO) + 16);
            ctx.fillStyle = 'rgba(44, 230, 255, 0.32)';
            ctx.fillRect(camX - 16, MAPA_ALTO, vistaAnchoMundo + 32, 2);
        }

        // Retícula sutil de apuntado táctil en mundo (ayuda visual al no haber cursor en celulares)
        const esTactilActivo = controlesTactiles && controlesTactiles.estaActivo();
        if (esTactilActivo && estadoJuego.pantalla === 'jugando') {
            const dibujarMiraTactil = (ent, estadoTactil, colorBase) => {
                if (!ent || ent.muerto) return;
                const hombro = ent.obtenerHombro();
                const ang = Math.atan2(ent.apuntado.y - hombro.y, ent.apuntado.x - hombro.x);
                const cos = Math.cos(ang);
                const sin = Math.sin(ang);
                const distIni = 58;
                const distFin = 138;
                const disparando = Boolean(estadoTactil && estadoTactil.disparando);

                ctx.save();
                ctx.strokeStyle = disparando ? 'rgba(255, 160, 80, 0.55)' : colorBase;
                ctx.lineWidth = 1.6;
                ctx.setLineDash([5, 6]);
                ctx.beginPath();
                ctx.moveTo(hombro.x + cos * distIni, hombro.y + sin * distIni);
                ctx.lineTo(hombro.x + cos * distFin, hombro.y + sin * distFin);
                ctx.stroke();
                ctx.setLineDash([]);

                const rx = hombro.x + cos * (distFin + 6);
                const ry = hombro.y + sin * (distFin + 6);
                ctx.strokeStyle = disparando ? 'rgba(255, 120, 80, 0.92)' : colorBase;
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            };

            dibujarMiraTactil(jugador, input.tactilP1, 'rgba(44, 230, 255, 0.58)');
            if (jugador2) {
                dibujarMiraTactil(jugador2, input.tactilP2, 'rgba(255, 118, 117, 0.62)');
            }
        }

        // Nombres y barras overhead (con viewport culling y etiquetas cacheadas)
        const mostrarBarraOverhead = configModo.total > 2;
        for (let i = 0, len = entidades.length; i < len; i++) {
            const ent = entidades[i];
            if (ent.muerto) continue;
            const ex = ent.posicion.x;
            const ey = ent.posicion.y;
            if (ex + ent.ancho < visMinX || ex > visMaxX || ey + ent.alto < visMinY || ey > visMaxY) {
                continue;
            }
            const colorEtiqueta = ent.esHumano && mostrarBarraOverhead ? '#ffffff' : ent.colorBase;
            ent.dibujarNombre(ctx, ent.nombre, colorEtiqueta, mostrarBarraOverhead);
        }

        // Muros laterales (solo si están dentro del viewport)
        if (camX < 4) {
            ctx.fillStyle = '#394445';
            ctx.fillRect(-MARGEN_BORDE_CAMARA, techoMuro, MARGEN_BORDE_CAMARA, altoMuro);
            ctx.fillStyle = '#5f6c6d';
            ctx.fillRect(-4, techoMuro, 4, altoMuro);
        }
        if (camX + vistaAnchoMundo > MAPA_ANCHO - 4) {
            ctx.fillStyle = '#394445';
            ctx.fillRect(MAPA_ANCHO, techoMuro, MARGEN_BORDE_CAMARA, altoMuro);
            ctx.fillStyle = '#5f6c6d';
            ctx.fillRect(MAPA_ANCHO, techoMuro, 4, altoMuro);
        }

        // Proyectiles con sprites cacheados y viewport culling
        const pMinX = camX - 16;
        const pMaxX = camX + vistaAnchoMundo + 16;
        const pMinY = camY - 16;
        const pMaxY = camY + vistaAltoMundo + 16;
        for (let i = 0, len = proyectiles.length; i < len; i++) {
            const p = proyectiles[i];
            const px = p.posicion.x;
            const py = p.posicion.y;
            if (px < pMinX || px > pMaxX || py < pMinY || py > pMaxY) continue;
            p.dibujar(ctx);
        }

        // Partículas: actualización, swap-and-pop y dibujo por lote sin save/restore
        let idxPart = particulas.length - 1;
        while (idxPart >= 0) {
            const p = particulas[idxPart];
            if (dtParticulas > 0) {
                p.actualizar(dtParticulas);
            }
            if (p.vida <= 0) {
                const ult = particulas.pop();
                if (idxPart < particulas.length) {
                    particulas[idxPart] = ult;
                }
                Particula.liberar(p);
            } else {
                const px = p.posicion.x;
                const py = p.posicion.y;
                if (px >= pMinX && px <= pMaxX && py >= pMinY && py <= pMaxY) {
                    p.dibujarRapido(ctx);
                }
            }
            idxPart--;
        }
        ctx.globalAlpha = 1;

        ctx.restore();

        dibujarEfectoCamaraLenta();
        dibujarHUD(ctx, vista, {
            jugador,
            jugador2,
            enemigo,
            entidades,
            estadoJuego,
            configModo,
            camara,
            dt: dtHud,
            esTactil: controlesTactiles ? controlesTactiles.estaActivo() : false,
            reservaInferior: controlesTactiles ? controlesTactiles.obtenerReservaInferior(vista) : 0
        });
    }

    function buclePrincipal(tiempoAhora) {
        requestAnimationFrame(buclePrincipal);

        if (pestanaOculta) {
            tiempoAnterior = tiempoAhora;
            return;
        }

        const deltaMs = tiempoAhora - tiempoAnterior;
        tiempoAnterior = tiempoAhora;
        const dt = Math.min(Math.max(deltaMs, 0) / (1000 / 60), 3);

        if (estadoJuego.pantalla === 'inicio') {
            // Limitar el fondo suave del menú a ~30 FPS (salvo durante transición de mapa)
            acumMenuMs += deltaMs;
            const intervaloMenu = progresoTransicionMapa < 1 ? 16 : 33;
            if (acumMenuMs >= intervaloMenu) {
                const dtMenu = Math.min(acumMenuMs / (1000 / 60), 3);
                acumMenuMs = 0;
                dibujarFondoMenuVivo(dtMenu);
            }
            return;
        }

        if (estadoJuego.pantalla === 'jugando') {
            actualizarRendimientoAdaptativo(deltaMs);

            for (let i = 0, len = entidades.length; i < len; i++) {
                if (estadoJuego.pantalla !== 'jugando') break;
                entidades[i].actualizar(dt, plataformas);
            }

            if (estadoJuego.pantalla === 'jugando') {
                actualizarProyectiles(dt, true);
            }

            if (estadoJuego.killFeed.length > 0) {
                for (let i = estadoJuego.killFeed.length - 1; i >= 0; i--) {
                    estadoJuego.killFeed[i].vida -= dt;
                    if (estadoJuego.killFeed[i].vida <= 0) {
                        estadoJuego.killFeed.splice(i, 1);
                    }
                }
            }

            if (estadoJuego.rachaP1.tiempoRestante > 0) {
                estadoJuego.rachaP1.tiempoRestante = Math.max(0, estadoJuego.rachaP1.tiempoRestante - dt);
                if (estadoJuego.rachaP1.tiempoRestante === 0) {
                    estadoJuego.rachaP1.cantidad = 0;
                }
            }

            if (estadoJuego.bannerTactico) {
                estadoJuego.bannerTactico.vida -= dt;
                if (estadoJuego.bannerTactico.vida <= 0) {
                    estadoJuego.bannerTactico = null;
                }
            }

            if (estadoJuego.pantalla === 'jugando') {
                actualizarCamaraJuego();
            }

            const dtVisual = estadoJuego.pantalla === 'gameover' ? dt * obtenerEscalaTiempo() : dt;
            renderizarEscenaJuego(dtVisual, dtVisual);
        } else if (estadoJuego.pantalla === 'gameover') {
            if (escenaGameOverCongelada) {
                return;
            }

            let dtSim = 0;
            if (camaraLenta.activa) {
                camaraLenta.tiempo += dt;
                dtSim = dt * obtenerEscalaTiempo();

                for (let i = 0, len = entidades.length; i < len; i++) {
                    entidades[i].actualizarCamaraLenta(dtSim, plataformas);
                }

                actualizarProyectiles(dtSim, false);

                if (!camaraLenta.pantallaMostrada && camaraLenta.tiempo >= CAMARA_LENTA_RETARDO_GAMEOVER) {
                    mostrarPantallaGameOver();
                }

                if (camaraLenta.pantallaMostrada) {
                    framesPostGameOver += dt;
                    // Una vez mostrada la pantalla y disipadas las partículas, congelar fondo (0% CPU/GPU)
                    if (framesPostGameOver >= 110 || (framesPostGameOver >= 40 && particulas.length === 0 && proyectiles.length === 0)) {
                        escenaGameOverCongelada = true;
                    }
                }
            }

            renderizarEscenaJuego(dtSim, dtSim);
        }
    }

    // Eventos de ventana, orientación y visibilidad
    function manejarCambioTamano() {
        const tam = leerTamanoViewport();
        vista.width = tam.width;
        vista.height = tam.height;
        aplicarTamanoCanvas();
        input.actualizarRectLienzo(lienzo);
        if (estadoJuego.pantalla === 'inicio') {
            dibujarFondoMenuVivo(0);
        } else if (estadoJuego.pantalla === 'jugando' || estadoJuego.pantalla === 'gameover') {
            actualizarCamaraJuego();
            if (escenaGameOverCongelada) {
                renderizarEscenaJuego(0, 0);
            }
        }
    }

    window.addEventListener('resize', manejarCambioTamano, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(manejarCambioTamano, 120), { passive: true });
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', manejarCambioTamano, { passive: true });
    }

    document.addEventListener('visibilitychange', () => {
        pestanaOculta = document.hidden;
        audio.establecerOculto(pestanaOculta);
        if (pestanaOculta && controlesTactiles) {
            controlesTactiles.resetear();
        }
        if (!pestanaOculta) {
            tiempoAnterior = performance.now();
            framesCalentamiento = 10;
        }
    });

    // Event listeners de audio e interfaz (iOS requiere touchstart/click para desbloquear audio)
    const desbloquearAudio = () => {
        audio.desbloquear();
    };
    document.addEventListener('pointerdown', desbloquearAudio, { passive: true });
    document.addEventListener('touchstart', desbloquearAudio, { passive: true });
    document.addEventListener('keydown', desbloquearAudio);

    if (botonAudio) {
        botonAudio.addEventListener('click', () => {
            audio.alternarSilencio();
            actualizarBotonAudio();
            if (!audio.silenciado) {
                audio.reproducirClicUI();
            }
            botonAudio.blur();
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.code === 'KeyM' && !e.repeat) {
            audio.alternarSilencio();
            actualizarBotonAudio();
            if (!audio.silenciado) {
                audio.reproducirClicUI();
            }
        }
    });

    botonJugar.addEventListener('click', () => {
        audio.desbloquear();
        audio.reproducirInicioPartida();
        estadoJuego.pantalla = 'jugando';
        pantallaInicio.style.display = 'none';
        reiniciarJuego();
    });

    function volverAlInicio() {
        resetearCamaraLenta();
        input.resetear();
        if (controlesTactiles) {
            controlesTactiles.establecerVisible(false, false);
        }
        Proyectil.limpiarLista(proyectiles);
        Particula.limpiarLista(particulas);
        estadoJuego.killFeed = [];
        estadoJuego.bannerTactico = null;
        estadoJuego.rachaP1 = { cantidad: 0, tiempoRestante: 0 };
        estadoJuego.puntoPartidaAnunciado = {};
        resetearHUD();

        claveMapaActual = modoJuego === '2j' ? '2j' : '1j';
        plataformas = crearPlataformas(modoJuego);
        capaPlataformas = obtenerCapaPlataformas(claveMapaActual, plataformas);
        capaPlataformasPrevias = null;
        progresoTransicionMapa = 1;
        acumMenuMs = 999;

        estadoJuego.pantalla = 'inicio';
        pantallaInicio.style.display = 'flex';
        pantallaInicio.scrollTop = 0;
    }

    botonInicio.addEventListener('click', () => {
        audio.desbloquear();
        audio.reproducirClicUI();
        volverAlInicio();
    });

    botonesDificultad.forEach(boton => {
        boton.addEventListener('click', () => {
            audio.desbloquear();
            audio.reproducirClicUI();
            botonesDificultad.forEach(b => b.classList.remove('seleccionado'));
            boton.classList.add('seleccionado');
            dificultadActual = boton.dataset.dificultad;
        });
    });

    botonesModo.forEach(boton => {
        boton.addEventListener('click', () => {
            audio.desbloquear();
            audio.reproducirClicUI();
            botonesModo.forEach(b => b.classList.remove('seleccionado'));
            boton.classList.add('seleccionado');
            modoJuego = boton.dataset.modo;
            configModo = obtenerConfigModo(modoJuego);
            actualizarResumenModo();

            const nuevoMapa = modoJuego === '2j' ? '2j' : '1j';
            if (nuevoMapa !== claveMapaActual) {
                capaPlataformasPrevias = capaPlataformas;
                plataformas = crearPlataformas(modoJuego);
                claveMapaActual = nuevoMapa;
                capaPlataformas = obtenerCapaPlataformas(claveMapaActual, plataformas);
                progresoTransicionMapa = 0;
            }

            const esLocal2J = configModo.esLocal2J;
            actualizarTextoControles();

            selectorDif.classList.toggle('desactivado', esLocal2J);
            selectorDif.setAttribute('aria-disabled', String(esLocal2J));
            botonesDificultad.forEach(b => {
                b.disabled = esLocal2J;
            });

            controlesCols.classList.toggle('con-j2', esLocal2J);
            contenedorJ2.classList.toggle('visible', esLocal2J);
            contenedorJ2.setAttribute('aria-hidden', String(!esLocal2J));
        });
    });

    // Primer pintado inmediato del menú y arranque del bucle
    dibujarFondoMenuVivo(0);
    requestAnimationFrame(buclePrincipal);
})();
