// ============================================================
// CLASE INPUT (manejo del teclado y ratón sin reflows por mousemove)
// ============================================================
export class Input {
    constructor() {
        // Teclas P1 (WASD + disparo S)
        this.teclasP1 = {
            izquierda: { presionada: false, codigo: 'KeyA' },
            derecha: { presionada: false, codigo: 'KeyD' },
            saltar: { presionada: false, codigo: 'KeyW' },
            disparar: { presionada: false, codigo: 'KeyS' }
        };

        // Teclas P2 (IJKL + disparo K)
        this.teclasP2 = {
            izquierda: { presionada: false, codigo: 'KeyJ' },
            derecha: { presionada: false, codigo: 'KeyL' },
            saltar: { presionada: false, codigo: 'KeyI' },
            disparar: { presionada: false, codigo: 'KeyK' }
        };

        // Rotación de apuntado P1 (Q antihorario, E horario)
        this.teclasRotacionP1 = {
            antihorario: { presionada: false, codigo: 'KeyQ' },
            horario: { presionada: false, codigo: 'KeyE' }
        };

        // Rotación de apuntado P2 (U antihorario, O horario)
        this.teclasRotacionP2 = {
            antihorario: { presionada: false, codigo: 'KeyU' },
            horario: { presionada: false, codigo: 'KeyO' }
        };

        // Mapa directo código -> estado de tecla (O(1) en keydown/keyup)
        this._mapaTeclas = {
            [this.teclasP1.izquierda.codigo]: this.teclasP1.izquierda,
            [this.teclasP1.derecha.codigo]: this.teclasP1.derecha,
            [this.teclasP1.saltar.codigo]: this.teclasP1.saltar,
            [this.teclasP1.disparar.codigo]: this.teclasP1.disparar,
            [this.teclasP2.izquierda.codigo]: this.teclasP2.izquierda,
            [this.teclasP2.derecha.codigo]: this.teclasP2.derecha,
            [this.teclasP2.saltar.codigo]: this.teclasP2.saltar,
            [this.teclasP2.disparar.codigo]: this.teclasP2.disparar,
            [this.teclasRotacionP1.antihorario.codigo]: this.teclasRotacionP1.antihorario,
            [this.teclasRotacionP1.horario.codigo]: this.teclasRotacionP1.horario,
            [this.teclasRotacionP2.antihorario.codigo]: this.teclasRotacionP2.antihorario,
            [this.teclasRotacionP2.horario.codigo]: this.teclasRotacionP2.horario
        };

        this._lienzoLeft = 0;
        this._lienzoTop = 0;
        this._ultimoTouchMs = -10000;

        // Estado de controles táctiles (P1 y P2 para dispositivos móviles/tablets)
        this.tactilP1 = {
            dirX: 0,
            angulo: 0,
            modoAngulo: false,
            disparando: false,
            saltoHasta: 0
        };
        this.tactilP2 = {
            dirX: 0,
            angulo: Math.PI,
            modoAngulo: false,
            disparando: false,
            saltoHasta: 0
        };

        // Estado del ratón con coordenadas de pantalla (CSS) y conversión dinámica al mundo
        this.raton = {
            pantallaX: typeof window !== 'undefined' ? window.innerWidth / 2 : 0,
            pantallaY: typeof window !== 'undefined' ? window.innerHeight / 2 : 0,
            _camara: null,
            get x() {
                const zoom = this._camara ? this._camara.zoom : 1;
                return this.pantallaX / zoom + (this._camara ? this._camara.x : 0);
            },
            set x(val) {
                const zoom = this._camara ? this._camara.zoom : 1;
                this.pantallaX = (val - (this._camara ? this._camara.x : 0)) * zoom;
            },
            get y() {
                const zoom = this._camara ? this._camara.zoom : 1;
                return this.pantallaY / zoom + (this._camara ? this._camara.y : 0);
            },
            set y(val) {
                const zoom = this._camara ? this._camara.zoom : 1;
                this.pantallaY = (val - (this._camara ? this._camara.y : 0)) * zoom;
            },
            presionado: false
        };
    }

    actualizarRectLienzo(lienzo) {
        if (!lienzo) return;
        const rect = lienzo.getBoundingClientRect();
        this._lienzoLeft = rect.left;
        this._lienzoTop = rect.top;
    }

    registrarToque() {
        this._ultimoTouchMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }

    _esEventoRatonSintetico() {
        const ahora = typeof performance !== 'undefined' ? performance.now() : Date.now();
        return (ahora - this._ultimoTouchMs) < 500;
    }

    esTeclaDeJuego(codigo) {
        return Boolean(this._mapaTeclas[codigo]);
    }

    actualizarPunteroPantalla(clientX, clientY) {
        this.raton.pantallaX = clientX - this._lienzoLeft;
        this.raton.pantallaY = clientY - this._lienzoTop;
    }

    configurarEventos(estadoJuego, camara, lienzo, refs) {
        const self = this;
        const mapaTeclas = this._mapaTeclas;

        this.actualizarRectLienzo(lienzo);
        const actualizarRect = () => self.actualizarRectLienzo(lienzo);
        window.addEventListener('resize', actualizarRect, { passive: true });
        window.addEventListener('orientationchange', () => setTimeout(actualizarRect, 120), { passive: true });
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', actualizarRect, { passive: true });
        }

        document.addEventListener('keydown', (e) => {
            const tecla = e.code;
            const entrada = mapaTeclas[tecla];
            if (entrada) {
                entrada.presionada = true;
            }

            // Saltos (evitar repetición automática del SO y solo prevenir default si ese jugador está activo)
            if (estadoJuego.pantalla === 'jugando') {
                if (tecla === self.teclasP1.saltar.codigo && refs.jugador) {
                    e.preventDefault();
                    if (!e.repeat) {
                        refs.jugador.saltar();
                    }
                } else if (tecla === self.teclasP2.saltar.codigo && refs.jugador2) {
                    e.preventDefault();
                    if (!e.repeat) {
                        refs.jugador2.saltar();
                    }
                }
            }
        });

        document.addEventListener('keyup', (e) => {
            const entrada = mapaTeclas[e.code];
            if (entrada) {
                entrada.presionada = false;
            }
        });

        this.raton._camara = camara;

        document.addEventListener('mousemove', (e) => {
            if (self._esEventoRatonSintetico()) return;
            self.tactilP1.modoAngulo = false;
            self.raton.pantallaX = e.clientX - self._lienzoLeft;
            self.raton.pantallaY = e.clientY - self._lienzoTop;
        }, { passive: true });

        document.addEventListener('mousedown', (e) => {
            if (self._esEventoRatonSintetico()) return;
            if (e.button === 0 && e.target === lienzo && estadoJuego.pantalla === 'jugando') {
                self.tactilP1.modoAngulo = false;
                self.raton.presionado = true;
            }
        });

        document.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                self.raton.presionado = false;
            }
        });

        window.addEventListener('blur', () => {
            self.resetear();
        });

        lienzo.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });
    }

    resetearTactil(mantenerAngulo = false) {
        this.tactilP1.dirX = 0;
        this.tactilP1.disparando = false;
        this.tactilP1.saltoHasta = 0;
        this.tactilP2.dirX = 0;
        this.tactilP2.disparando = false;
        this.tactilP2.saltoHasta = 0;
        if (!mantenerAngulo) {
            this.tactilP1.angulo = 0;
            this.tactilP1.modoAngulo = false;
            this.tactilP2.angulo = Math.PI;
            this.tactilP2.modoAngulo = false;
        }
    }

    resetear() {
        this.teclasP1.izquierda.presionada = false;
        this.teclasP1.derecha.presionada = false;
        this.teclasP1.saltar.presionada = false;
        this.teclasP1.disparar.presionada = false;
        this.teclasP2.izquierda.presionada = false;
        this.teclasP2.derecha.presionada = false;
        this.teclasP2.saltar.presionada = false;
        this.teclasP2.disparar.presionada = false;
        this.teclasRotacionP1.antihorario.presionada = false;
        this.teclasRotacionP1.horario.presionada = false;
        this.teclasRotacionP2.antihorario.presionada = false;
        this.teclasRotacionP2.horario.presionada = false;
        this.raton.presionado = false;
        this.resetearTactil(false);
    }
}
