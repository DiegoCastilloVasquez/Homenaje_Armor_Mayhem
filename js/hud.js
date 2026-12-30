// ============================================================
// HUD TÁCTICO SCI-FI EQUILIBRADO (con caché offscreen por capas)
// ============================================================

const FUENTE_HUD = '"Bahnschrift", "Segoe UI", system-ui, sans-serif';
const FUENTE_MONO = '"Consolas", "Courier New", monospace';

let estadoBarras = new WeakMap();
let tiempoPulsoHUD = 0;

// Cachés de capas HUD (solo se redibujan cuando cambia su estado)
const cachePaneles = new Map();
const cacheRetratos = new Map();
const cacheBadgesFuera = new Map();
let cachePildora = { clave: '', canvas: null };
let cacheEquipos = { clave: '', canvas: null };
let cacheFFA = { clave: '', canvas: null, ordenados: [], puestoP1: 1 };

// Buffers reutilizables para indicadores fuera de pantalla (cero asignaciones)
const posUsadasX = [];
const posUsadasY = [];

export function resetearHUD() {
    estadoBarras = new WeakMap();
    tiempoPulsoHUD = 0;
    cachePaneles.clear();
    cachePildora.clave = '';
    cacheEquipos.clave = '';
    cacheFFA.clave = '';
    cacheFFA.ordenados = [];
    cacheFFA.puestoP1 = 1;
}

function obtenerColorRGB(hex, fallback = [52, 152, 219]) {
    if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length < 7) {
        return fallback;
    }
    const r = parseInt(hex.substring(1, 3), 16);
    const g = parseInt(hex.substring(3, 5), 16);
    const b = parseInt(hex.substring(5, 7), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return fallback;
    return [r, g, b];
}

function actualizarEstadoBarra(entidad, dt) {
    if (!entidad) return { saludDiferida: 0, flash: 0 };
    const saludActual = Math.max(0, entidad.salud);
    let registro = estadoBarras.get(entidad);

    if (!registro) {
        registro = {
            saludDiferida: saludActual,
            ultimaSalud: saludActual,
            esperaCaida: 0,
            flash: 0
        };
        estadoBarras.set(entidad, registro);
        return registro;
    }

    if (saludActual < registro.ultimaSalud) {
        registro.esperaCaida = 14;
        registro.flash = 1;
    } else if (saludActual > registro.saludDiferida) {
        registro.saludDiferida = saludActual;
        registro.esperaCaida = 0;
    }

    registro.ultimaSalud = saludActual;

    if (registro.esperaCaida > 0) {
        registro.esperaCaida = Math.max(0, registro.esperaCaida - dt);
    } else if (registro.saludDiferida > saludActual) {
        const diff = registro.saludDiferida - saludActual;
        const paso = Math.max(0.35 * dt, diff * Math.min(1, 0.13 * dt));
        registro.saludDiferida = Math.max(saludActual, registro.saludDiferida - paso);
    }

    if (registro.flash > 0) {
        registro.flash = Math.max(0, registro.flash - 0.085 * dt);
    }

    return registro;
}

function trazarBiselado(ctx, x, y, w, h, c = 7) {
    const tl = typeof c === 'number' ? c : (c.tl || 0);
    const tr = typeof c === 'number' ? c : (c.tr || 0);
    const br = typeof c === 'number' ? c : (c.br || 0);
    const bl = typeof c === 'number' ? c : (c.bl || 0);

    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr > 0) ctx.lineTo(x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    if (br > 0) ctx.lineTo(x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    if (bl > 0) ctx.lineTo(x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.closePath();
}

function dibujarTextoConContorno(ctx, texto, x, y, colorRelleno, maxWidth) {
    ctx.strokeStyle = 'rgba(4, 8, 14, 0.78)';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.fillStyle = colorRelleno;
    if (maxWidth !== undefined) {
        ctx.strokeText(texto, x, y, maxWidth);
        ctx.fillText(texto, x, y, maxWidth);
    } else {
        ctx.strokeText(texto, x, y);
        ctx.fillText(texto, x, y);
    }
}

/**
 * Obtiene un retrato de casco pre-renderizado (glow del visor horneado UNA sola vez).
 */
function obtenerSpriteRetratoCasco(colorBase, tam, miraDerecha, estadoVisual) {
    const clave = `${colorBase}|${tam}|${miraDerecha ? 1 : 0}|${estadoVisual}`;
    let sprite = cacheRetratos.get(clave);
    if (sprite) return sprite;

    const pad = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(tam + pad * 2);
    canvas.height = Math.ceil(tam + pad * 2);
    const ctx = canvas.getContext('2d');

    const [r, g, b] = obtenerColorRGB(colorBase);
    const colorOscuro = `rgb(${Math.max(12, r - 55)}, ${Math.max(12, g - 55)}, ${Math.max(12, b - 55)})`;
    const colorBrillo = `rgb(${Math.min(255, r + 48)}, ${Math.min(255, g + 48)}, ${Math.min(255, b + 48)})`;
    const muerto = estadoVisual === 'muerto';
    const flashAlto = estadoVisual === 'flashAlto';
    const flashMedio = estadoVisual === 'flashMedio';
    const bisel = Math.max(4, Math.round(tam * 0.18));

    trazarBiselado(ctx, pad, pad, tam, tam, { tl: bisel, tr: 2, br: bisel, bl: 2 });
    ctx.fillStyle = muerto ? 'rgba(32, 14, 18, 0.85)' : 'rgba(12, 20, 31, 0.9)';
    ctx.fill();

    ctx.lineWidth = 1.2;
    if (flashAlto) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    } else if (flashMedio) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    } else if (muerto) {
        ctx.strokeStyle = 'rgba(231, 76, 60, 0.65)';
    } else {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.62)`;
    }
    ctx.stroke();

    const cx = pad + tam / 2;
    const cy = pad + tam / 2 + 0.5;
    const radio = tam * 0.31;
    const dir = miraDerecha ? 1 : -1;

    ctx.save();
    if (muerto) {
        ctx.globalAlpha = 0.28;
    }

    const gradCasco = ctx.createLinearGradient(cx - radio, cy - radio, cx + radio, cy + radio);
    gradCasco.addColorStop(0, flashAlto ? '#ffffff' : colorBrillo);
    gradCasco.addColorStop(0.55, flashAlto ? '#eaf6ff' : colorBase);
    gradCasco.addColorStop(1, colorOscuro);

    ctx.fillStyle = gradCasco;
    ctx.strokeStyle = '#0c1016';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radio, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cresta superior
    ctx.fillStyle = '#283240';
    ctx.fillRect(cx - radio * 0.22, cy - radio - 0.5, radio * 0.44, radio * 0.38);

    // Visor neón cian (glow horneado una sola vez en el sprite)
    const visorW = radio * 1.04;
    const visorH = Math.max(3.5, radio * 0.40);
    const visorX = dir === 1 ? cx - radio * 0.06 : cx - visorW + radio * 0.06;
    const visorY = cy - visorH * 0.45;

    ctx.fillStyle = '#090d12';
    ctx.fillRect(visorX - 0.8, visorY - 0.8, visorW + 1.6, visorH + 1.6);

    ctx.shadowColor = '#2ce6ff';
    ctx.shadowBlur = 5;
    ctx.fillStyle = '#38eeff';
    ctx.fillRect(visorX, visorY, visorW, visorH);

    ctx.restore();

    sprite = { canvas, pad };
    cacheRetratos.set(clave, sprite);
    return sprite;
}

function dibujarRetratoCasco(ctx, x, y, tam, entidad, miraDerecha, flash) {
    const muerto = entidad.muerto;
    const estadoVisual = muerto
        ? 'muerto'
        : flash > 0.45
            ? 'flashAlto'
            : flash > 0.15
                ? 'flashMedio'
                : 'normal';

    const sprite = obtenerSpriteRetratoCasco(entidad.colorBase || '#3498db', tam, miraDerecha, estadoVisual);
    ctx.drawImage(sprite.canvas, x - sprite.pad, y - sprite.pad);

    if (muerto) {
        const seg = Math.max(0.1, entidad.tiempoReaparicion / 60).toFixed(1);
        ctx.font = `bold ${tam < 32 ? 9 : 10.5}px ${FUENTE_MONO}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        dibujarTextoConContorno(ctx, `${seg}s`, x + tam / 2, y + tam / 2 + 0.5, '#ff7675');
    }
}

/**
 * Panel equilibrado de combatiente cacheado en canvas offscreen.
 * En >85% de los frames (sin cambio de HP/bajas) se dibuja con 1 solo drawImage.
 */
function dibujarPanelCombatiente(ctx, {
    claveCache,
    entidad,
    etiqueta,
    x,
    y,
    anchoPanel,
    altoPanel,
    alineacion = 'izq',
    bajas = 0,
    limiteBajas = 5,
    mostrarPips = true,
    subTexto = null,
    dt = 1
}) {
    if (!entidad) return;

    const esIzq = alineacion === 'izq';
    const estado = actualizarEstadoBarra(entidad, dt);
    const salud = Math.max(0, entidad.salud);
    const saludMax = Math.max(1, entidad.saludMaxima);
    const propSalud = Math.min(1, salud / saludMax);
    const propDiferida = Math.min(1, Math.max(propSalud, estado.saludDiferida / saludMax));

    const pulsoCritico = (!entidad.muerto && propSalud > 0 && propSalud <= 0.25)
        ? Math.round((Math.sin(tiempoPulsoHUD * 9) * 0.16 + 0.84) * 12) / 12
        : 1;

    const deadTenths = entidad.muerto ? Math.max(1, Math.round((entidad.tiempoReaparicion / 60) * 10)) : 0;
    const flashStep = Math.round(estado.flash * 10);
    const difPx = Math.round(propDiferida * 200);
    const saludCeil = Math.ceil(salud);
    const clave = `${anchoPanel}|${altoPanel}|${etiqueta}|${entidad.colorBase}|${saludCeil}|${saludMax}|${difPx}|${flashStep}|${deadTenths}|${bajas}|${limiteBajas}|${mostrarPips ? 1 : 0}|${subTexto || ''}|${pulsoCritico}`;

    const pad = 2;
    let entrada = cachePaneles.get(claveCache);
    if (!entrada) {
        const canvas = document.createElement('canvas');
        entrada = { canvas, ctx: canvas.getContext('2d'), clave: '' };
        cachePaneles.set(claveCache, entrada);
    }

    if (entrada.clave !== clave) {
        entrada.clave = clave;
        const wTotal = anchoPanel + pad * 2;
        const hTotal = altoPanel + pad * 2;
        if (entrada.canvas.width !== wTotal || entrada.canvas.height !== hTotal) {
            entrada.canvas.width = wTotal;
            entrada.canvas.height = hTotal;
        } else {
            entrada.ctx.clearRect(0, 0, wTotal, hTotal);
        }

        const pctx = entrada.ctx;
        const compacto = anchoPanel < 180;
        const ox = pad;
        const oy = pad;

        const biselExt = 9;
        const esquinas = esIzq
            ? { tl: 3, tr: biselExt, br: biselExt, bl: 3 }
            : { tl: biselExt, tr: 3, br: 3, bl: biselExt };

        trazarBiselado(pctx, ox, oy, anchoPanel, altoPanel, esquinas);
        const gradPlaca = pctx.createLinearGradient(ox, oy, ox, oy + altoPanel);
        gradPlaca.addColorStop(0, 'rgba(12, 20, 31, 0.80)');
        gradPlaca.addColorStop(1, 'rgba(8, 14, 22, 0.84)');
        pctx.fillStyle = gradPlaca;
        pctx.fill();

        pctx.strokeStyle = estado.flash > 0.2
            ? `rgba(255, 205, 165, ${(0.35 + estado.flash * 0.5).toFixed(2)})`
            : 'rgba(145, 200, 232, 0.20)';
        pctx.lineWidth = 1.2;
        pctx.stroke();

        // Acento lateral fino
        pctx.fillStyle = entidad.colorBase;
        if (esIzq) {
            pctx.fillRect(ox, oy + 3, 2.5, altoPanel - 6);
        } else {
            pctx.fillRect(ox + anchoPanel - 2.5, oy + 3, 2.5, altoPanel - 6);
        }

        // Retrato del casco
        const padRet = compacto ? 6 : 7;
        const tamRetrato = altoPanel - padRet * 2;
        const retratoX = esIzq ? ox + padRet + 2.5 : ox + anchoPanel - padRet - 2.5 - tamRetrato;
        const retratoY = oy + padRet;
        dibujarRetratoCasco(pctx, retratoX, retratoY, tamRetrato, entidad, esIzq, estado.flash);

        const gapRetrato = compacto ? 7 : 9;
        const contenidoX = esIzq ? retratoX + tamRetrato + gapRetrato : ox + padRet + 2.5;
        const contenidoW = Math.max(42, anchoPanel - tamRetrato - padRet * 2 - gapRetrato - 5);

        // Fila superior: Nombre y HP
        const yTextoSup = oy + (compacto ? 14 : 15.5);
        pctx.font = `700 ${compacto ? 11 : 12.5}px ${FUENTE_HUD}`;
        pctx.textBaseline = 'alphabetic';

        const txtHP = entidad.muerto
            ? 'CAÍDO'
            : compacto
                ? `${saludCeil}`
                : `${saludCeil}/${saludMax}`;
        const colorHP = entidad.muerto ? '#ff7675' : propSalud <= 0.25 ? '#ff7675' : '#bceaff';

        if (esIzq) {
            pctx.textAlign = 'left';
            dibujarTextoConContorno(pctx, etiqueta, contenidoX, yTextoSup, '#eef6fd', contenidoW * 0.60);
            pctx.textAlign = 'right';
            pctx.font = `bold ${compacto ? 10 : 11.5}px ${FUENTE_MONO}`;
            dibujarTextoConContorno(pctx, txtHP, contenidoX + contenidoW, yTextoSup, colorHP, contenidoW * 0.38);
        } else {
            pctx.textAlign = 'right';
            dibujarTextoConContorno(pctx, etiqueta, contenidoX + contenidoW, yTextoSup, '#eef6fd', contenidoW * 0.60);
            pctx.textAlign = 'left';
            pctx.font = `bold ${compacto ? 10 : 11.5}px ${FUENTE_MONO}`;
            dibujarTextoConContorno(pctx, txtHP, contenidoX, yTextoSup, colorHP, contenidoW * 0.38);
        }

        // Barra de salud (solo se dibuja cuando el panel se ensucia)
        const barraY = oy + (compacto ? 19 : 21);
        const barraH = compacto ? 10 : 11;
        const biselBarra = 3;

        pctx.save();
        trazarBiselado(pctx, contenidoX, barraY, contenidoW, barraH, {
            tl: esIzq ? 1.5 : biselBarra,
            tr: esIzq ? biselBarra : 1.5,
            br: esIzq ? 1.5 : biselBarra,
            bl: esIzq ? biselBarra : 1.5
        });
        pctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
        pctx.fill();
        pctx.clip();

        if (propDiferida > propSalud + 0.002) {
            const wTrail = contenidoW * propDiferida;
            const xTrail = esIzq ? contenidoX : contenidoX + contenidoW - wTrail;
            const gradTrail = pctx.createLinearGradient(0, barraY, 0, barraY + barraH);
            gradTrail.addColorStop(0, '#fff2d6');
            gradTrail.addColorStop(1, '#f08a24');
            pctx.fillStyle = gradTrail;
            pctx.fillRect(xTrail, barraY, wTrail, barraH);
        }

        if (propSalud > 0) {
            const wSalud = contenidoW * propSalud;
            const xSalud = esIzq ? contenidoX : contenidoX + contenidoW - wSalud;

            const gradSalud = pctx.createLinearGradient(0, barraY, 0, barraY + barraH);
            if (propSalud > 0.5) {
                gradSalud.addColorStop(0, '#4be691');
                gradSalud.addColorStop(1, '#1da362');
            } else if (propSalud > 0.25) {
                gradSalud.addColorStop(0, '#ffca5c');
                gradSalud.addColorStop(1, '#d67410');
            } else {
                gradSalud.addColorStop(0, `rgba(255, 110, 108, ${pulsoCritico.toFixed(2)})`);
                gradSalud.addColorStop(1, `rgba(186, 36, 28, ${pulsoCritico.toFixed(2)})`);
            }

            pctx.fillStyle = gradSalud;
            pctx.fillRect(xSalud, barraY, wSalud, barraH);

            pctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
            pctx.fillRect(xSalud, barraY, wSalud, 2.5);
        }

        // 5 segmentos cada 20 HP
        pctx.fillStyle = 'rgba(8, 13, 21, 0.72)';
        for (let i = 1; i < 5; i++) {
            const segX = Math.round(contenidoX + (contenidoW * i) / 5);
            pctx.fillRect(segX, barraY, 1.3, barraH);
        }

        pctx.restore();

        // Contorno fino de la barra
        trazarBiselado(pctx, contenidoX, barraY, contenidoW, barraH, {
            tl: esIzq ? 1.5 : biselBarra,
            tr: esIzq ? biselBarra : 1.5,
            br: esIzq ? 1.5 : biselBarra,
            bl: esIzq ? biselBarra : 1.5
        });
        pctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        pctx.lineWidth = 0.9;
        pctx.stroke();

        // Fila inferior: Pips de bajas o subTexto
        const filaInfY = barraY + barraH + (compacto ? 11 : 12.5);
        pctx.textBaseline = 'alphabetic';
        if (mostrarPips && limiteBajas > 0 && limiteBajas <= 10) {
            const etiquetaBajas = `BAJAS ${bajas}/${limiteBajas}`;
            pctx.font = `bold ${compacto ? 9 : 10}px ${FUENTE_MONO}`;

            const pipW = compacto ? 7 : 9;
            const pipH = 4.5;
            const pipGap = 3;
            const totalPipsW = limiteBajas * pipW + (limiteBajas - 1) * pipGap;
            const cabeConPips = contenidoW >= totalPipsW + (compacto ? 48 : 66);

            if (esIzq) {
                pctx.textAlign = 'left';
                dibujarTextoConContorno(pctx, etiquetaBajas, contenidoX, filaInfY, '#f1c40f');
                if (cabeConPips) {
                    const inicioX = contenidoX + contenidoW - totalPipsW;
                    for (let i = 0; i < limiteBajas; i++) {
                        pctx.fillStyle = i < bajas ? '#f1c40f' : 'rgba(255, 255, 255, 0.14)';
                        pctx.fillRect(inicioX + i * (pipW + pipGap), filaInfY - pipH - 1, pipW, pipH);
                    }
                }
            } else {
                pctx.textAlign = 'right';
                dibujarTextoConContorno(pctx, etiquetaBajas, contenidoX + contenidoW, filaInfY, '#f1c40f');
                if (cabeConPips) {
                    for (let i = 0; i < limiteBajas; i++) {
                        pctx.fillStyle = i < bajas ? '#f1c40f' : 'rgba(255, 255, 255, 0.14)';
                        pctx.fillRect(contenidoX + i * (pipW + pipGap), filaInfY - pipH - 1, pipW, pipH);
                    }
                }
            }
        } else if (subTexto) {
            pctx.font = `bold ${compacto ? 9.5 : 10.5}px ${FUENTE_MONO}`;
            pctx.textAlign = esIzq ? 'left' : 'right';
            dibujarTextoConContorno(
                pctx,
                subTexto,
                esIzq ? contenidoX : contenidoX + contenidoW,
                filaInfY,
                '#f1c40f',
                contenidoW
            );
        }
    }

    ctx.drawImage(entrada.canvas, x - pad, y - pad);
}

/**
 * Píldora central estática (cacheada una sola vez por partida).
 */
function dibujarPildoraDuelo(ctx, vista, configModo, margen, anchoPanelLat) {
    const anchoCentro = 166;
    const espacioLibre = vista.width - (margen + anchoPanelLat) * 2;
    if (espacioLibre < anchoCentro + 24) return;

    const alto = 26;
    const pad = 2;
    const clave = `${configModo.tipo}|${configModo.limiteBajas}`;

    if (cachePildora.clave !== clave) {
        cachePildora.clave = clave;
        const canvas = cachePildora.canvas || document.createElement('canvas');
        canvas.width = anchoCentro + pad * 2;
        canvas.height = alto + pad * 2;
        cachePildora.canvas = canvas;

        const pctx = canvas.getContext('2d');
        pctx.clearRect(0, 0, canvas.width, canvas.height);

        trazarBiselado(pctx, pad, pad, anchoCentro, alto, { tl: 3, tr: 3, br: 7, bl: 7 });
        pctx.fillStyle = 'rgba(10, 17, 27, 0.78)';
        pctx.fill();
        pctx.strokeStyle = 'rgba(44, 230, 255, 0.24)';
        pctx.lineWidth = 1;
        pctx.stroke();

        pctx.fillStyle = 'rgba(44, 230, 255, 0.72)';
        pctx.fillRect(pad + 22, pad, anchoCentro - 44, 1.5);

        const midX = pad + anchoCentro * 0.48;
        pctx.fillStyle = 'rgba(145, 200, 232, 0.35)';
        pctx.fillRect(midX, pad + 6, 1.2, alto - 12);

        pctx.textBaseline = 'middle';
        pctx.font = `bold 10.5px ${FUENTE_MONO}`;
        const prefijo = configModo.tipo === 'local2j' ? 'DUELO 2J' : '1 VS 1';
        pctx.textAlign = 'right';
        dibujarTextoConContorno(pctx, prefijo, midX - 9, pad + alto / 2 + 0.5, '#dcebf7');
        pctx.textAlign = 'left';
        dibujarTextoConContorno(pctx, `META ${configModo.limiteBajas}`, midX + 9, pad + alto / 2 + 0.5, '#f1c40f');
    }

    const x = (vista.width - anchoCentro) / 2;
    ctx.drawImage(cachePildora.canvas, x - pad, margen - pad);
}

function obtenerSpriteBadgeFuera(texto, colorBorde, colorTexto, anchoBadge, altoBadge, conAcentoIzq) {
    const clave = `${texto}|${colorBorde}|${colorTexto}|${anchoBadge}|${altoBadge}|${conAcentoIzq ? 1 : 0}`;
    let sprite = cacheBadgesFuera.get(clave);
    if (sprite) return sprite;

    const pad = 2;
    const canvas = document.createElement('canvas');
    canvas.width = anchoBadge + pad * 2;
    canvas.height = altoBadge + pad * 2;
    const bctx = canvas.getContext('2d');

    trazarBiselado(bctx, pad, pad, anchoBadge, altoBadge, 4);
    bctx.fillStyle = conAcentoIzq ? 'rgba(13, 20, 30, 0.84)' : 'rgba(11, 18, 28, 0.82)';
    bctx.fill();
    bctx.strokeStyle = colorBorde;
    bctx.lineWidth = 1.4;
    bctx.stroke();

    if (conAcentoIzq) {
        bctx.fillStyle = '#e74c3c';
        bctx.fillRect(pad + 2, pad + 3, 2.5, altoBadge - 6);
    }

    bctx.font = `bold 11px ${FUENTE_MONO}`;
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    dibujarTextoConContorno(
        bctx,
        texto,
        pad + anchoBadge / 2 + (conAcentoIzq ? 1 : 0),
        pad + altoBadge / 2 + 0.5,
        colorTexto
    );

    sprite = { canvas, pad };
    cacheBadgesFuera.set(clave, sprite);
    return sprite;
}

function dibujarIndicadorFueraDePantalla1J(ctx, vista, enemigo, camara, margenSuperior, margenInferior = 52) {
    if (!enemigo || enemigo.muerto || !camara || camara.zoom <= 0) return;

    const ex = (enemigo.posicion.x - camara.x) * camara.zoom;
    const ey = (enemigo.posicion.y - camara.y) * camara.zoom;
    const ew = enemigo.ancho * camara.zoom;
    const eh = enemigo.alto * camara.zoom;

    const fueraIzq = ex + ew < 0;
    const fueraDer = ex > vista.width;
    const fueraArr = ey + eh < 0;
    const fueraAba = ey > vista.height;

    if (!fueraIzq && !fueraDer && !fueraArr && !fueraAba) return;

    const margenBorde = 12;
    const anchoBadge = 62;
    const altoBadge = 23;
    const centroX = ex + ew * 0.5;
    const centroY = ey + eh * 0.5;

    const bx = Math.max(margenBorde, Math.min(vista.width - margenBorde - anchoBadge, centroX - anchoBadge * 0.5));
    const maxY = Math.max(margenSuperior, vista.height - margenInferior - altoBadge);
    const by = Math.max(margenSuperior, Math.min(maxY, centroY - altoBadge * 0.5));

    let texto = 'BOT';
    if (fueraDer) texto = 'BOT ▶';
    else if (fueraIzq) texto = '◀ BOT';
    else if (fueraArr) texto = '▲ BOT';
    else if (fueraAba) texto = '▼ BOT';

    const sprite = obtenerSpriteBadgeFuera(texto, 'rgba(231, 76, 60, 0.82)', '#ffffff', anchoBadge, altoBadge, true);
    ctx.drawImage(sprite.canvas, bx - sprite.pad, by - sprite.pad);
}

function colisionaBadge(cx, cy, anchoBadge, altoBadge) {
    const limX = anchoBadge + 4;
    const limY = altoBadge + 4;
    for (let i = 0, len = posUsadasX.length; i < len; i++) {
        if (Math.abs(cx - posUsadasX[i]) < limX && Math.abs(cy - posUsadasY[i]) < limY) {
            return true;
        }
    }
    return false;
}

function dibujarIndicadoresEnemigosMulti(ctx, vista, jugador, entidades, camara, margenSuperior, margenInferior = 54) {
    if (!jugador || !entidades || !camara || camara.zoom <= 0) return;

    const margenBorde = 10;
    const anchoBadge = 26;
    const altoBadge = 20;
    posUsadasX.length = 0;
    posUsadasY.length = 0;

    const minY = margenSuperior;
    const maxY = Math.max(minY, vista.height - margenInferior - altoBadge);
    const pasoY = altoBadge + 4;
    const zoom = camara.zoom;

    for (let i = 0, len = entidades.length; i < len; i++) {
        const ent = entidades[i];
        if (!ent || ent.muerto || !jugador.esEnemigo(ent)) continue;

        const ex = (ent.posicion.x - camara.x) * zoom;
        const ey = (ent.posicion.y - camara.y) * zoom;
        const ew = ent.ancho * zoom;
        const eh = ent.alto * zoom;

        const fueraIzq = ex + ew < 0;
        const fueraDer = ex > vista.width;
        const fueraArr = ey + eh < 0;
        const fueraAba = ey > vista.height;

        if (!fueraIzq && !fueraDer && !fueraArr && !fueraAba) continue;

        const centroX = ex + ew * 0.5;
        const centroY = ey + eh * 0.5;

        const bx = Math.max(margenBorde, Math.min(vista.width - margenBorde - anchoBadge, centroX - anchoBadge * 0.5));
        const byInicial = Math.max(minY, Math.min(maxY, centroY - altoBadge * 0.5));
        let by = byInicial;

        if (colisionaBadge(bx, by, anchoBadge, altoBadge)) {
            let encontrado = false;
            for (let k = 1; k <= 12; k++) {
                const abajo = byInicial + pasoY * k;
                if (abajo <= maxY && !colisionaBadge(bx, abajo, anchoBadge, altoBadge)) {
                    by = abajo;
                    encontrado = true;
                    break;
                }
                const arriba = byInicial - pasoY * k;
                if (arriba >= minY && !colisionaBadge(bx, arriba, anchoBadge, altoBadge)) {
                    by = arriba;
                    encontrado = true;
                    break;
                }
            }
            if (!encontrado) {
                by = Math.min(maxY, byInicial + pasoY);
            }
        }
        posUsadasX.push(bx);
        posUsadasY.push(by);

        let flecha = '●';
        if (fueraDer) flecha = '▶';
        else if (fueraIzq) flecha = '◀';
        else if (fueraArr) flecha = '▲';
        else if (fueraAba) flecha = '▼';

        const sprite = obtenerSpriteBadgeFuera(flecha, ent.colorBase, ent.colorBase, anchoBadge, altoBadge, false);
        ctx.drawImage(sprite.canvas, bx - sprite.pad, by - sprite.pad);
    }
}

function dibujarMarcadorEquipos(ctx, vista, entidades, estadoJuego, configModo, margen, anchoPanelP1) {
    const anchoPanelGrande = 282;
    const espacioMinimo = 14;
    const cabeCentrado = (vista.width - anchoPanelGrande) / 2 >= margen + anchoPanelP1 + espacioMinimo;
    const compacto = !cabeCentrado;
    const anchoDisponibleCompacto = Math.max(148, vista.width - margen * 2 - anchoPanelP1 - 10);
    const anchoPanel = compacto ? Math.min(216, anchoDisponibleCompacto) : anchoPanelGrande;
    const altoPanel = compacto ? 48 : 52;
    const x = compacto ? vista.width - margen - anchoPanel : (vista.width - anchoPanel) / 2;
    const y = margen;

    const bajasAzul = estadoJuego.bajasEquipos.azul;
    const bajasRojo = estadoJuego.bajasEquipos.rojo;
    let mascaraMuertos = 0;
    for (let i = 0; i < entidades.length; i++) {
        if (entidades[i].muerto) mascaraMuertos |= (1 << i);
    }

    const clave = `${anchoPanel}|${altoPanel}|${bajasAzul}|${bajasRojo}|${mascaraMuertos}|${configModo.id}`;
    const pad = 2;

    if (cacheEquipos.clave !== clave) {
        cacheEquipos.clave = clave;
        const canvas = cacheEquipos.canvas || document.createElement('canvas');
        const wTotal = anchoPanel + pad * 2;
        const hTotal = altoPanel + pad * 2;
        if (canvas.width !== wTotal || canvas.height !== hTotal) {
            canvas.width = wTotal;
            canvas.height = hTotal;
        }
        cacheEquipos.canvas = canvas;
        const pctx = canvas.getContext('2d');
        pctx.clearRect(0, 0, wTotal, hTotal);

        const ox = pad;
        const oy = pad;
        const muyEstrecho = anchoPanel < 190;

        trazarBiselado(pctx, ox, oy, anchoPanel, altoPanel, { tl: 5, tr: 5, br: 10, bl: 10 });
        const gradPanel = pctx.createLinearGradient(ox, oy, ox, oy + altoPanel);
        gradPanel.addColorStop(0, 'rgba(12, 20, 31, 0.82)');
        gradPanel.addColorStop(1, 'rgba(8, 14, 22, 0.86)');
        pctx.fillStyle = gradPanel;
        pctx.fill();
        pctx.strokeStyle = 'rgba(145, 200, 232, 0.20)';
        pctx.lineWidth = 1.2;
        pctx.stroke();

        // Acentos laterales finos
        pctx.fillStyle = '#3498db';
        pctx.fillRect(ox, oy + 5, 3, altoPanel - 14);
        pctx.fillStyle = '#e74c3c';
        pctx.fillRect(ox + anchoPanel - 3, oy + 5, 3, altoPanel - 14);

        const padLat = muyEstrecho ? 10 : 13;
        pctx.textBaseline = 'alphabetic';
        pctx.font = `700 ${compacto ? 10 : 10.5}px ${FUENTE_HUD}`;
        pctx.textAlign = 'left';
        dibujarTextoConContorno(pctx, 'AZUL', ox + padLat, oy + 15, '#5dade2');
        pctx.font = `bold ${muyEstrecho ? 17 : compacto ? 19 : 23}px ${FUENTE_MONO}`;
        dibujarTextoConContorno(pctx, String(bajasAzul), ox + padLat, oy + (compacto ? 36 : 39), '#ffffff');

        const radioDot = muyEstrecho ? 2.8 : 3.2;
        const pasoDot = muyEstrecho ? 7.5 : compacto ? 9 : 10.5;
        const offsetDot = muyEstrecho ? 36 : compacto ? 44 : 56;
        const dyDot = oy + (compacto ? 31 : 34);

        let idxAzul = 0;
        let idxRojo = 0;
        for (let i = 0; i < entidades.length; i++) {
            const ent = entidades[i];
            if (ent.equipo === 'azul') {
                const dx = ox + offsetDot + (idxAzul++) * pasoDot;
                pctx.beginPath();
                pctx.arc(dx, dyDot, radioDot, 0, Math.PI * 2);
                pctx.fillStyle = ent.muerto ? 'rgba(93, 173, 226, 0.22)' : '#38b6ff';
                pctx.fill();
                if (ent.esHumano && !ent.muerto) {
                    pctx.strokeStyle = '#ffffff';
                    pctx.lineWidth = 1.1;
                    pctx.stroke();
                }
            } else if (ent.equipo === 'rojo') {
                const dx = ox + anchoPanel - offsetDot - (idxRojo++) * pasoDot;
                pctx.beginPath();
                pctx.arc(dx, dyDot, radioDot, 0, Math.PI * 2);
                pctx.fillStyle = ent.muerto ? 'rgba(231, 76, 60, 0.22)' : '#ff5252';
                pctx.fill();
            }
        }

        if (!muyEstrecho) {
            const divOffset = compacto ? 34 : 44;
            pctx.fillStyle = 'rgba(145, 200, 232, 0.18)';
            pctx.fillRect(ox + anchoPanel / 2 - divOffset, oy + 9, 1, altoPanel - 18);
            pctx.fillRect(ox + anchoPanel / 2 + divOffset, oy + 9, 1, altoPanel - 18);
        }

        pctx.textAlign = 'center';
        pctx.font = `700 ${compacto ? 10.5 : 12}px ${FUENTE_HUD}`;
        dibujarTextoConContorno(pctx, configModo.etiqueta, ox + anchoPanel / 2, oy + 19, '#e6f0f9');
        pctx.font = `bold ${compacto ? 9.5 : 10.5}px ${FUENTE_MONO}`;
        dibujarTextoConContorno(pctx, `META ${configModo.limiteBajas}`, ox + anchoPanel / 2, oy + (compacto ? 35 : 37), '#f1c40f');

        pctx.font = `700 ${compacto ? 10 : 10.5}px ${FUENTE_HUD}`;
        pctx.textAlign = 'right';
        dibujarTextoConContorno(pctx, 'ROJO', ox + anchoPanel - padLat, oy + 15, '#ff7675');
        pctx.font = `bold ${muyEstrecho ? 17 : compacto ? 19 : 23}px ${FUENTE_MONO}`;
        dibujarTextoConContorno(pctx, String(bajasRojo), ox + anchoPanel - padLat, oy + (compacto ? 36 : 39), '#ffffff');
    }

    ctx.drawImage(cacheEquipos.canvas, x - pad, y - pad);
}

function ordenarClasificacion(entidades) {
    return [...entidades].sort((a, b) => {
        if (b.bajas !== a.bajas) return b.bajas - a.bajas;
        if (a.muertes !== b.muertes) return a.muertes - b.muertes;
        if (a.esHumano !== b.esHumano) return a.esHumano ? -1 : 1;
        return a.nombre.localeCompare(b.nombre);
    });
}

function actualizarCacheFFA(vista, jugador, entidades, configModo) {
    const compacto = vista.width < 560;
    const anchoPanel = compacto ? Math.min(182, Math.floor(vista.width * 0.45)) : 216;

    let firma = `${anchoPanel}|${compacto ? 1 : 0}|${configModo.id}`;
    for (let i = 0; i < entidades.length; i++) {
        const e = entidades[i];
        firma += `|${e.bajas},${e.muertes},${e.muerto ? 1 : 0}`;
    }

    if (cacheFFA.clave === firma && cacheFFA.canvas) {
        return { anchoPanel, pad: 2 };
    }

    cacheFFA.clave = firma;
    const ordenados = ordenarClasificacion(entidades);
    cacheFFA.ordenados = ordenados;
    cacheFFA.puestoP1 = jugador ? ordenados.indexOf(jugador) + 1 : 1;

    const maxFilas = compacto ? 4 : Math.min(5, ordenados.length);
    const filas = [];
    for (let i = 0; i < maxFilas; i++) {
        filas.push({ ent: ordenados[i], puesto: i + 1 });
    }
    if (jugador) {
        const idxP1 = cacheFFA.puestoP1 - 1;
        if (idxP1 >= maxFilas && filas.length > 0) {
            filas[filas.length - 1] = { ent: jugador, puesto: idxP1 + 1 };
        }
    }

    const altoCabecera = 23;
    const altoFila = 19.5;
    const altoPanel = altoCabecera + filas.length * altoFila + 7;
    const pad = 2;

    const canvas = cacheFFA.canvas || document.createElement('canvas');
    const wTotal = anchoPanel + pad * 2;
    const hTotal = Math.ceil(altoPanel + pad * 2);
    if (canvas.width !== wTotal || canvas.height !== hTotal) {
        canvas.width = wTotal;
        canvas.height = hTotal;
    }
    cacheFFA.canvas = canvas;

    const pctx = canvas.getContext('2d');
    pctx.clearRect(0, 0, wTotal, hTotal);

    const ox = pad;
    const oy = pad;

    trazarBiselado(pctx, ox, oy, anchoPanel, altoPanel, { tl: 8, tr: 3, br: 3, bl: 8 });
    pctx.fillStyle = 'rgba(11, 18, 28, 0.80)';
    pctx.fill();
    pctx.strokeStyle = 'rgba(145, 200, 232, 0.22)';
    pctx.lineWidth = 1.2;
    pctx.stroke();

    pctx.fillStyle = 'rgba(44, 230, 255, 0.68)';
    pctx.fillRect(ox + 12, oy, anchoPanel - 20, 1.5);

    pctx.textBaseline = 'alphabetic';
    pctx.font = `700 10.5px ${FUENTE_HUD}`;
    pctx.textAlign = 'left';
    dibujarTextoConContorno(pctx, `FFA: ${configModo.total}`, ox + 11, oy + 15.5, '#92dcf5');
    pctx.textAlign = 'right';
    pctx.font = `bold 10.5px ${FUENTE_MONO}`;
    dibujarTextoConContorno(pctx, `META ${configModo.limiteBajas}`, ox + anchoPanel - 10, oy + 15.5, '#f1c40f');

    const gradDiv = pctx.createLinearGradient(ox + 8, 0, ox + anchoPanel - 8, 0);
    gradDiv.addColorStop(0, 'rgba(44, 230, 255, 0.26)');
    gradDiv.addColorStop(1, 'rgba(145, 200, 232, 0.10)');
    pctx.fillStyle = gradDiv;
    pctx.fillRect(ox + 8, oy + altoCabecera, anchoPanel - 16, 1);

    for (let i = 0; i < filas.length; i++) {
        const { ent, puesto } = filas[i];
        const ry = oy + altoCabecera + 3.5 + i * altoFila;
        if (ent.esHumano) {
            pctx.fillStyle = 'rgba(44, 230, 255, 0.14)';
            pctx.fillRect(ox + 4, ry, anchoPanel - 8, altoFila - 2);
        }

        pctx.fillStyle = ent.colorBase;
        pctx.fillRect(ox + 10, ry + 4, 3.5, 9.5);

        pctx.font = `bold ${compacto ? 10.5 : 11.5}px ${FUENTE_MONO}`;
        pctx.textAlign = 'left';
        const colorTexto = ent.muerto ? '#7f8c8d' : ent.esHumano ? '#ffffff' : '#dce7f2';
        dibujarTextoConContorno(pctx, `#${puesto} ${ent.nombre}`, ox + 19, ry + 13, colorTexto, anchoPanel - 54);

        pctx.textAlign = 'right';
        dibujarTextoConContorno(pctx, String(ent.bajas), ox + anchoPanel - 10, ry + 13, '#f1c40f');
    }

    return { anchoPanel, pad };
}

function obtenerSpriteKillFeed(evento) {
    if (evento._spriteCanvas) return evento._spriteCanvas;

    const txtAsesino = evento.asesinoNombre;
    const txtSep = ' eliminó a ';
    const txtVictima = evento.victimaNombre;

    const canvas = document.createElement('canvas');
    const kctx = canvas.getContext('2d');
    kctx.font = `bold 11.5px ${FUENTE_MONO}`;

    const wA = kctx.measureText(txtAsesino).width;
    const wS = kctx.measureText(txtSep).width;
    const wV = kctx.measureText(txtVictima).width;
    const totalW = Math.ceil(wA + wS + wV + 22);
    const alto = 20;
    const pad = 2;

    canvas.width = totalW + pad * 2;
    canvas.height = alto + pad * 2;

    kctx.font = `bold 11.5px ${FUENTE_MONO}`;
    kctx.textAlign = 'left';
    kctx.textBaseline = 'alphabetic';

    trazarBiselado(kctx, pad, pad, totalW, 19.5, { tl: 2, tr: 5, br: 2, bl: 2 });
    kctx.fillStyle = 'rgba(10, 17, 26, 0.78)';
    kctx.fill();
    kctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    kctx.lineWidth = 0.9;
    kctx.stroke();

    kctx.fillStyle = evento.asesinoColor;
    kctx.fillRect(pad, pad, 2.5, 19.5);

    let cursorX = pad + 9;
    const baseY = pad + 13.5;
    dibujarTextoConContorno(kctx, txtAsesino, cursorX, baseY, evento.asesinoColor);
    cursorX += wA;
    dibujarTextoConContorno(kctx, txtSep, cursorX, baseY, '#cbd8e6');
    cursorX += wS;
    dibujarTextoConContorno(kctx, txtVictima, cursorX, baseY, evento.victimaColor);

    evento._spriteCanvas = canvas;
    return canvas;
}

function dibujarKillFeed(ctx, vista, killFeed, margen, desdeArribaY = null) {
    if (!killFeed || killFeed.length === 0) return;

    const altoFila = 23;
    const maxVisibles = desdeArribaY !== null ? 3 : 4;
    const inicio = Math.max(0, killFeed.length - maxVisibles);
    const visiblesLen = killFeed.length - inicio;

    if (desdeArribaY !== null) {
        for (let i = 0; i < visiblesLen; i++) {
            const evento = killFeed[inicio + i];
            const y = desdeArribaY + i * altoFila;
            const alfa = evento.vida < 45 ? Math.max(0, evento.vida / 45) : 1;

            const sprite = obtenerSpriteKillFeed(evento);
            ctx.globalAlpha = alfa;
            ctx.drawImage(sprite, margen - 2, y);
        }
        ctx.globalAlpha = 1;
        return;
    }

    const baseY = vista.height - 16;

    for (let i = 0; i < visiblesLen; i++) {
        const evento = killFeed[inicio + i];
        const filaDesdeAbajo = visiblesLen - 1 - i;
        const y = baseY - filaDesdeAbajo * altoFila;
        const alfa = evento.vida < 45 ? Math.max(0, evento.vida / 45) : 1;

        const sprite = obtenerSpriteKillFeed(evento);
        ctx.globalAlpha = alfa;
        ctx.drawImage(sprite, margen - 2, y - 17.5);
    }
    ctx.globalAlpha = 1;
}

function obtenerSpriteBanner(banner, vistaWidth) {
    const compacto = vistaWidth < 520;
    const ancho = compacto ? Math.min(vistaWidth - 40, 252) : 304;
    if (banner._spriteCanvas && banner._spriteAncho === ancho) {
        return banner._spriteCanvas;
    }

    const alto = banner.subtitulo ? 46 : 34;
    const pad = 4;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(ancho + pad * 2);
    canvas.height = alto + pad * 2;
    const bctx = canvas.getContext('2d');

    const [r, g, b] = obtenerColorRGB(banner.colorAcento, [44, 230, 255]);
    const bx = pad;
    const by = pad;

    trazarBiselado(bctx, bx, by, ancho, alto, 8);
    const grad = bctx.createLinearGradient(bx, 0, bx + ancho, 0);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.12)`);
    grad.addColorStop(0.5, 'rgba(10, 16, 25, 0.84)');
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.12)`);
    bctx.fillStyle = grad;
    bctx.fill();

    bctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.45)`;
    bctx.lineWidth = 1.2;
    bctx.stroke();

    const gradLinea = bctx.createLinearGradient(bx, 0, bx + ancho, 0);
    gradLinea.addColorStop(0, 'rgba(255,255,255,0)');
    gradLinea.addColorStop(0.5, banner.colorAcento);
    gradLinea.addColorStop(1, 'rgba(255,255,255,0)');
    bctx.fillStyle = gradLinea;
    bctx.fillRect(bx + 16, by + alto - 2, ancho - 32, 2);

    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.font = `800 ${compacto ? 14 : 16}px ${FUENTE_HUD}`;
    dibujarTextoConContorno(bctx, banner.titulo, cx, cy + (banner.subtitulo ? -7.5 : 0.5), '#ffffff', ancho - 24);

    if (banner.subtitulo) {
        bctx.font = `bold ${compacto ? 10 : 11}px ${FUENTE_MONO}`;
        dibujarTextoConContorno(bctx, banner.subtitulo, cx, cy + 10.5, banner.colorAcento, ancho - 24);
    }

    banner._spriteCanvas = canvas;
    banner._spriteAncho = ancho;
    return canvas;
}

/**
 * Banner táctico equilibrado (sprite pre-renderizado una sola vez por banner).
 */
function dibujarBannerTactico(ctx, vista, banner) {
    if (!banner || banner.vida <= 0) return;

    const transcurrido = banner.vidaMax - banner.vida;
    const entrada = transcurrido < 10 ? transcurrido * 0.1 : 1;
    const salida = banner.vida < 20 ? banner.vida * 0.05 : 1;
    const alfa = entrada < salida ? entrada : salida;
    const invEnt = 1 - entrada;
    const escala = 0.95 + 0.05 * (1 - invEnt * invEnt * invEnt);

    const cx = vista.width * 0.5;
    const cy = Math.min(vista.height * 0.20, 106);
    const sprite = obtenerSpriteBanner(banner, vista.width);

    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(cx, cy);
    if (escala !== 1) {
        ctx.scale(escala, escala);
    }
    ctx.drawImage(sprite, -sprite.width * 0.5, -sprite.height * 0.5);
    ctx.restore();
}

export function dibujarHUD(ctx, vista, {
    jugador,
    jugador2,
    enemigo,
    entidades = [],
    estadoJuego,
    configModo,
    camara = null,
    dt = 1,
    esTactil = false,
    reservaInferior = 0
}) {
    tiempoPulsoHUD += dt * (1 / 60);

    const margen = vista.width < 460 ? 10 : 16;
    const tipo = configModo ? configModo.tipo : 'duelo';
    const altoPanel = vista.width < 460 ? 46 : 51;
    const margenInferiorBadges = esTactil ? Math.max(145, reservaInferior + 18) : 54;
    const killFeedTopY = esTactil ? margen + altoPanel + 8 : null;

    if (tipo === 'duelo' || tipo === 'local2j') {
        const anchoPanel = Math.max(126, Math.min(254, Math.floor((vista.width - margen * 3) / 2)));

        dibujarPanelCombatiente(ctx, {
            claveCache: 'izq',
            entidad: jugador,
            etiqueta: 'Jugador 1',
            x: margen,
            y: margen,
            anchoPanel,
            altoPanel,
            alineacion: 'izq',
            bajas: estadoJuego.bajas.jugador,
            limiteBajas: configModo.limiteBajas,
            mostrarPips: true,
            dt
        });

        const objetivo = tipo === 'local2j' ? jugador2 : enemigo;
        const etiqueta = tipo === 'local2j' ? 'Jugador 2' : 'BOT';
        const bajasObjetivo = tipo === 'local2j' ? estadoJuego.bajas.jugador2 : estadoJuego.bajas.enemigo;

        if (objetivo) {
            dibujarPanelCombatiente(ctx, {
                claveCache: 'der',
                entidad: objetivo,
                etiqueta,
                x: vista.width - margen - anchoPanel,
                y: margen,
                anchoPanel,
                altoPanel,
                alineacion: 'der',
                bajas: bajasObjetivo,
                limiteBajas: configModo.limiteBajas,
                mostrarPips: true,
                dt
            });
        }

        dibujarPildoraDuelo(ctx, vista, configModo, margen, anchoPanel);

        if (tipo === 'duelo') {
            dibujarIndicadorFueraDePantalla1J(ctx, vista, enemigo, camara, margen + altoPanel + 13, margenInferiorBadges);
        }

        dibujarBannerTactico(ctx, vista, estadoJuego.bannerTactico);
        return;
    }

    const proporcionPanel = vista.width < 440 ? 0.42 : 0.35;
    const anchoPanel = Math.max(136, Math.min(240, Math.floor(vista.width * proporcionPanel)));

    if (tipo === 'equipos') {
        const subTexto = jugador ? `TUS BAJAS: ${jugador.bajas}` : '';
        dibujarPanelCombatiente(ctx, {
            claveCache: 'izq',
            entidad: jugador,
            etiqueta: 'Jugador 1',
            x: margen,
            y: margen,
            anchoPanel,
            altoPanel,
            alineacion: 'izq',
            mostrarPips: false,
            subTexto,
            dt
        });
        dibujarMarcadorEquipos(ctx, vista, entidades, estadoJuego, configModo, margen, anchoPanel);
        dibujarIndicadoresEnemigosMulti(ctx, vista, jugador, entidades, camara, margen + altoPanel + 15, margenInferiorBadges);
        dibujarKillFeed(ctx, vista, estadoJuego.killFeed, margen, killFeedTopY);
    } else if (tipo === 'ffa') {
        const { anchoPanel: anchoFFA, pad: padFFA } = actualizarCacheFFA(vista, jugador, entidades, configModo);
        const subTexto = jugador ? `BAJAS ${jugador.bajas}/${configModo.limiteBajas}  |  #${cacheFFA.puestoP1}` : '';
        dibujarPanelCombatiente(ctx, {
            claveCache: 'izq',
            entidad: jugador,
            etiqueta: 'Jugador 1',
            x: margen,
            y: margen,
            anchoPanel,
            altoPanel,
            alineacion: 'izq',
            mostrarPips: false,
            subTexto,
            dt
        });
        ctx.drawImage(cacheFFA.canvas, vista.width - margen - anchoFFA - padFFA, margen - padFFA);
        dibujarIndicadoresEnemigosMulti(ctx, vista, jugador, entidades, camara, margen + altoPanel + 15, margenInferiorBadges);
        dibujarKillFeed(ctx, vista, estadoJuego.killFeed, margen, killFeedTopY);
    }

    dibujarBannerTactico(ctx, vista, estadoJuego.bannerTactico);
}
