// ============================================================
// CONTROLES TÁCTILES MULTI-TOUCH PARA CELULARES Y TABLETS
// Soporta modos 1J / Equipos / FFA (twin-stick + salto + toque directo)
// y modo local 2J (dos sets independientes J1 azul / J2 rojo).
// ============================================================

const ZONA_MUERTA_MOV = 0.18;
const UMBRAL_SALTO_STICK = -0.60;
const RESET_SALTO_STICK = -0.32;
const ZONA_MUERTA_MIRA = 0.10;
const BUFFER_SALTO_MS = 120;

export function detectarDispositivoTactilPrimario() {
    if (typeof window === 'undefined') return false;
    const match = typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
    if (match) {
        if (match('(hover: none) and (pointer: coarse)').matches) return true;
        if (match('(pointer: coarse)').matches && !match('(pointer: fine)').matches) return true;
    }
    const tieneTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    const pantallaPequena = Math.min(window.innerWidth, window.innerHeight) <= 900;
    return tieneTouch && pantallaPequena && !(match && match('(pointer: fine)').matches);
}

class JoystickVirtual {
    constructor(elementoBase, {
        enCambio,
        enFin,
        alPresionar = null
    }) {
        this.base = elementoBase;
        this.perilla = elementoBase ? elementoBase.querySelector('.joystick-perilla') : null;
        this.enCambio = enCambio;
        this.enFin = enFin;
        this.alPresionar = alPresionar;
        this.pointerId = null;
        this.centroX = 0;
        this.centroY = 0;
        this.radioMax = 40;

        if (!this.base) return;

        this._onPointerDown = (e) => {
            if (this.pointerId !== null) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();

            this.pointerId = e.pointerId;
            try {
                this.base.setPointerCapture(e.pointerId);
            } catch {
                // Algunos navegadores no permiten capture en ciertos estados
            }

            const rect = this.base.getBoundingClientRect();
            this.centroX = rect.left + rect.width * 0.5;
            this.centroY = rect.top + rect.height * 0.5;
            this.radioMax = Math.max(22, rect.width * 0.36);

            this.base.classList.add('activo');
            if (this.alPresionar) this.alPresionar(e);
            this._procesarMovimiento(e.clientX, e.clientY);
        };

        this._onPointerMove = (e) => {
            if (e.pointerId !== this.pointerId) return;
            e.preventDefault();
            this._procesarMovimiento(e.clientX, e.clientY);
        };

        this._onPointerEnd = (e) => {
            if (e.pointerId !== this.pointerId) return;
            e.preventDefault();
            this.resetear();
        };

        this.base.addEventListener('pointerdown', this._onPointerDown, { passive: false });
        this.base.addEventListener('pointermove', this._onPointerMove, { passive: false });
        this.base.addEventListener('pointerup', this._onPointerEnd, { passive: false });
        this.base.addEventListener('pointercancel', this._onPointerEnd, { passive: false });
        this.base.addEventListener('lostpointercapture', this._onPointerEnd);
    }

    _procesarMovimiento(clientX, clientY) {
        const dx = clientX - this.centroX;
        const dy = clientY - this.centroY;
        const dist = Math.hypot(dx, dy);
        const clamped = dist > this.radioMax ? this.radioMax : dist;
        const angulo = dist > 0.001 ? Math.atan2(dy, dx) : 0;
        const offsetX = dist > 0.001 ? Math.cos(angulo) * clamped : 0;
        const offsetY = dist > 0.001 ? Math.sin(angulo) * clamped : 0;

        if (this.perilla) {
            this.perilla.style.transform = `translate3d(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px, 0)`;
        }

        const nx = offsetX / this.radioMax;
        const ny = offsetY / this.radioMax;
        const mag = clamped / this.radioMax;

        if (this.enCambio) {
            this.enCambio({ nx, ny, mag, angulo });
        }
    }

    resetear() {
        const estabaActivo = this.pointerId !== null;
        this.pointerId = null;
        if (this.base) {
            this.base.classList.remove('activo', 'disparando');
        }
        if (this.perilla) {
            this.perilla.style.transform = 'translate3d(0px, 0px, 0px)';
        }
        if (estabaActivo && this.enFin) {
            this.enFin();
        }
    }
}

export class ControlesTactiles {
    constructor({
        input,
        estadoJuego,
        lienzo,
        refs,
        onCambioModoTactil = null,
        onMenu = null,
        onAudio = null
    }) {
        this.input = input;
        this.estadoJuego = estadoJuego;
        this.lienzo = lienzo;
        this.refs = refs;
        this.onCambioModoTactil = onCambioModoTactil;
        this.onMenu = onMenu;
        this.onAudio = onAudio;

        this.esPrimario = detectarDispositivoTactilPrimario();
        this.activo = this.esPrimario;
        this.esLocal2J = false;
        this.visible = false;

        this._saltoStickBloqueadoP1 = false;
        this._saltoStickBloqueadoP2 = false;
        this._pointerLienzo = null;

        this.contenedor = document.getElementById('controlesTactiles');
        this.btnAudioTactil = document.getElementById('btnAudioTactil');
        this.btnFullscreenTactil = document.getElementById('btnFullscreenTactil');
        this.btnMenuTactil = document.getElementById('btnMenuTactil');

        this.joysticks = [];
        this._botonesSalto = [];

        this._configurarJoysticks();
        this._configurarBotonesSalto();
        this._configurarBarraUtilidad();
        this._configurarToqueLienzo();
        this._configurarDeteccionAutomatica();
        this._actualizarClaseBody();
    }

    estaActivo() {
        return this.activo;
    }

    obtenerReservaInferior(vista) {
        if (!this.activo || !this.visible || !vista) return 0;
        const esRetrato = vista.height > vista.width;
        if (esRetrato) {
            // En vertical reservamos un panel inferior debajo del suelo para que los pulgares nunca tapen la acción
            const base = this.esLocal2J ? 185 : 168;
            return Math.min(Math.round(vista.height * 0.29), base);
        }
        // En horizontal los joysticks quedan en las esquinas; pequeña holgura para barra inferior/borde
        return vista.height < 430 ? 18 : 0;
    }

    _actualizarClaseBody() {
        if (typeof document === 'undefined') return;
        document.body.classList.toggle('modo-tactil', this.activo);
        document.body.classList.toggle('tactil-jugando', this.activo && this.visible);
    }

    establecerActivo(nuevoEstado) {
        const valor = Boolean(nuevoEstado);
        if (this.activo === valor) return;
        this.activo = valor;
        if (!this.activo) {
            this.resetear();
        }
        this._actualizarVisibilidadDOM();
        this._actualizarClaseBody();
        if (this.onCambioModoTactil) {
            this.onCambioModoTactil(this.activo);
        }
    }

    establecerVisible(visible, esLocal2J = false) {
        this.visible = Boolean(visible);
        this.esLocal2J = Boolean(esLocal2J);
        if (!this.visible) {
            this.resetear();
        }
        this._actualizarVisibilidadDOM();
        this._actualizarClaseBody();
    }

    _actualizarVisibilidadDOM() {
        if (!this.contenedor) return;
        const mostrar = this.activo && this.visible;
        this.contenedor.classList.toggle('visible', mostrar);
        this.contenedor.classList.toggle('modo-2j', this.esLocal2J);
        this.contenedor.setAttribute('aria-hidden', String(!mostrar));
    }

    actualizarEstadoAudio(silenciado) {
        if (!this.btnAudioTactil) return;
        this.btnAudioTactil.classList.toggle('silenciado', silenciado);
        this.btnAudioTactil.setAttribute('aria-pressed', String(silenciado));
        this.btnAudioTactil.setAttribute('aria-label', silenciado ? 'Activar sonido' : 'Silenciar sonido');
        this.btnAudioTactil.textContent = silenciado ? '🔇' : '🔊';
    }

    _dispararSalto(jugador, estadoTactil) {
        if (this.estadoJuego.pantalla !== 'jugando' || !jugador) return;
        const salto = jugador.saltar();
        if (!salto && estadoTactil) {
            estadoTactil.saltoHasta = performance.now() + BUFFER_SALTO_MS;
        } else if (estadoTactil) {
            estadoTactil.saltoHasta = 0;
        }
    }

    _crearStickMovimiento(idElemento, obtenerJugador, estadoTactil, claveBloqueo) {
        const el = document.getElementById(idElemento);
        if (!el) return null;

        return new JoystickVirtual(el, {
            alPresionar: () => {
                this.input.registrarToque();
            },
            enCambio: ({ nx, ny }) => {
                this.input.registrarToque();
                if (Math.abs(nx) < ZONA_MUERTA_MOV) {
                    estadoTactil.dirX = 0;
                } else {
                    const signo = nx < 0 ? -1 : 1;
                    const norm = (Math.abs(nx) - ZONA_MUERTA_MOV) / (1 - ZONA_MUERTA_MOV);
                    // Rampa ágil: toque ligero = 0.55x, inclinación media/alta = 1.0x
                    const fuerza = Math.min(1, 0.55 + norm * 0.65);
                    estadoTactil.dirX = signo * fuerza;
                }

                // Empujar el stick claramente hacia arriba permite saltar cómodamente con 2 pulgares
                if (ny < UMBRAL_SALTO_STICK && Math.abs(ny) > Math.abs(nx) * 0.85) {
                    if (!this[claveBloqueo]) {
                        this[claveBloqueo] = true;
                        this._dispararSalto(obtenerJugador(), estadoTactil);
                    }
                } else if (ny > RESET_SALTO_STICK) {
                    this[claveBloqueo] = false;
                }
            },
            enFin: () => {
                estadoTactil.dirX = 0;
                this[claveBloqueo] = false;
            }
        });
    }

    _crearStickApuntado(idElemento, estadoTactil) {
        const el = document.getElementById(idElemento);
        if (!el) return null;

        return new JoystickVirtual(el, {
            alPresionar: () => {
                this.input.registrarToque();
                estadoTactil.modoAngulo = true;
                estadoTactil.disparando = true;
                el.classList.add('disparando');
            },
            enCambio: ({ mag, angulo }) => {
                this.input.registrarToque();
                estadoTactil.modoAngulo = true;
                if (mag >= ZONA_MUERTA_MIRA) {
                    estadoTactil.angulo = angulo;
                }
                estadoTactil.disparando = true;
                el.classList.add('disparando');
            },
            enFin: () => {
                estadoTactil.disparando = false;
                el.classList.remove('disparando');
            }
        });
    }

    _configurarJoysticks() {
        const sticks = [
            // Modo 1J / Equipos / FFA
            this._crearStickMovimiento('stickMovP1', () => this.refs.jugador, this.input.tactilP1, '_saltoStickBloqueadoP1'),
            this._crearStickApuntado('stickMiraP1', this.input.tactilP1),
            // Modo local 2J
            this._crearStickMovimiento('stickMov2J_P1', () => this.refs.jugador, this.input.tactilP1, '_saltoStickBloqueadoP1'),
            this._crearStickApuntado('stickMira2J_P1', this.input.tactilP1),
            this._crearStickMovimiento('stickMov2J_P2', () => this.refs.jugador2, this.input.tactilP2, '_saltoStickBloqueadoP2'),
            this._crearStickApuntado('stickMira2J_P2', this.input.tactilP2)
        ];
        this.joysticks = sticks.filter(Boolean);
    }

    _vincularBotonSalto(idElemento, obtenerJugador, estadoTactil) {
        const btn = document.getElementById(idElemento);
        if (!btn) return;
        const estado = { btn, pointerId: null };
        this._botonesSalto.push(estado);

        btn.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            this.input.registrarToque();
            estado.pointerId = e.pointerId;
            try {
                btn.setPointerCapture(e.pointerId);
            } catch {
                // Ignorar
            }
            btn.classList.add('presionado');
            this._dispararSalto(obtenerJugador(), estadoTactil);
        }, { passive: false });

        const liberar = (e) => {
            if (e.pointerId !== estado.pointerId) return;
            estado.pointerId = null;
            btn.classList.remove('presionado');
        };
        btn.addEventListener('pointerup', liberar);
        btn.addEventListener('pointercancel', liberar);
        btn.addEventListener('lostpointercapture', liberar);
    }

    _configurarBotonesSalto() {
        this._vincularBotonSalto('btnSaltarP1', () => this.refs.jugador, this.input.tactilP1);
        this._vincularBotonSalto('btnSaltar2J_P1', () => this.refs.jugador, this.input.tactilP1);
        this._vincularBotonSalto('btnSaltar2J_P2', () => this.refs.jugador2, this.input.tactilP2);
    }

    _configurarBarraUtilidad() {
        if (this.btnAudioTactil) {
            this.btnAudioTactil.addEventListener('click', (e) => {
                e.stopPropagation();
                if (this.onAudio) this.onAudio();
                this.btnAudioTactil.blur();
            });
        }

        if (this.btnMenuTactil) {
            this.btnMenuTactil.addEventListener('click', (e) => {
                e.stopPropagation();
                if (this.onMenu) this.onMenu();
                this.btnMenuTactil.blur();
            });
        }

        if (this.btnFullscreenTactil) {
            const docEl = document.documentElement;
            const soportaFS = Boolean(
                (docEl.requestFullscreen || docEl.webkitRequestFullscreen) &&
                (document.fullscreenEnabled !== false)
            );
            if (!soportaFS) {
                this.btnFullscreenTactil.style.display = 'none';
            } else {
                const actualizarIconoFS = () => {
                    const activoFS = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
                    this.btnFullscreenTactil.classList.toggle('activo-fs', activoFS);
                    this.btnFullscreenTactil.setAttribute('aria-pressed', String(activoFS));
                    this.btnFullscreenTactil.setAttribute('aria-label', activoFS ? 'Salir de pantalla completa' : 'Pantalla completa');
                    this.btnFullscreenTactil.textContent = activoFS ? '⤢' : '⛶';
                };
                actualizarIconoFS();
                document.addEventListener('fullscreenchange', actualizarIconoFS);
                document.addEventListener('webkitfullscreenchange', actualizarIconoFS);

                this.btnFullscreenTactil.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const activoFS = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
                    try {
                        if (!activoFS) {
                            const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
                            const p = req.call(docEl);
                            if (p && typeof p.catch === 'function') p.catch(() => {});
                        } else {
                            const exit = document.exitFullscreen || document.webkitExitFullscreen;
                            if (exit) {
                                const p = exit.call(document);
                                if (p && typeof p.catch === 'function') p.catch(() => {});
                            }
                        }
                    } catch {
                        // Ignorar si el navegador bloquea fullscreen
                    }
                    this.btnFullscreenTactil.blur();
                });
            }
        }
    }

    _configurarToqueLienzo() {
        if (!this.lienzo) return;

        // Evitar zoom por doble toque, scroll o menú contextual al tocar el lienzo en partida
        this.lienzo.addEventListener('touchstart', (e) => {
            if (this.estadoJuego.pantalla === 'jugando') {
                e.preventDefault();
            }
        }, { passive: false });

        if (this.contenedor) {
            this.contenedor.addEventListener('touchstart', (e) => {
                if (this.estadoJuego.pantalla === 'jugando' && !e.target.closest('.barra-utilidad-tactil')) {
                    e.preventDefault();
                }
            }, { passive: false });
        }

        // En modos de 1 jugador, tocar y arrastrar directamente sobre el lienzo apunta y dispara hacia ese punto
        this.lienzo.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse') return;
            if (this.estadoJuego.pantalla !== 'jugando' || this.esLocal2J) return;
            if (this._pointerLienzo !== null) return;

            e.preventDefault();
            this.input.registrarToque();
            this.establecerActivo(true);
            this._pointerLienzo = e.pointerId;
            try {
                this.lienzo.setPointerCapture(e.pointerId);
            } catch {
                // Ignorar
            }
            this.input.tactilP1.modoAngulo = false;
            this.input.actualizarPunteroPantalla(e.clientX, e.clientY);
            this.input.tactilP1.disparando = true;
        }, { passive: false });

        this.lienzo.addEventListener('pointermove', (e) => {
            if (e.pointerId !== this._pointerLienzo) return;
            e.preventDefault();
            this.input.registrarToque();
            this.input.actualizarPunteroPantalla(e.clientX, e.clientY);
        }, { passive: false });

        const finalizarToqueLienzo = (e) => {
            if (e.pointerId !== this._pointerLienzo) return;
            this._pointerLienzo = null;
            // Solo detener disparo si el stick de mira no está activo
            const stickMiraActivo = this.joysticks.some(j => j.base && j.base.id === 'stickMiraP1' && j.pointerId !== null);
            if (!stickMiraActivo) {
                this.input.tactilP1.disparando = false;
            }
        };

        this.lienzo.addEventListener('pointerup', finalizarToqueLienzo);
        this.lienzo.addEventListener('pointercancel', finalizarToqueLienzo);
        this.lienzo.addEventListener('lostpointercapture', finalizarToqueLienzo);
    }

    _configurarDeteccionAutomatica() {
        document.addEventListener('touchstart', () => {
            this.input.registrarToque();
            if (!this.activo) {
                this.establecerActivo(true);
            }
        }, { passive: true });

        document.addEventListener('keydown', (e) => {
            if (this.esPrimario) return;
            if (this.input.esTeclaDeJuego(e.code)) {
                this.establecerActivo(false);
            }
        });

        window.addEventListener('blur', () => {
            this.resetear();
        });
    }

    resetear() {
        this._pointerLienzo = null;
        this._saltoStickBloqueadoP1 = false;
        this._saltoStickBloqueadoP2 = false;
        for (let i = 0; i < this.joysticks.length; i++) {
            this.joysticks[i].resetear();
        }
        for (let i = 0; i < this._botonesSalto.length; i++) {
            this._botonesSalto[i].pointerId = null;
            this._botonesSalto[i].btn.classList.remove('presionado');
        }
        this.input.resetearTactil();
    }
}
