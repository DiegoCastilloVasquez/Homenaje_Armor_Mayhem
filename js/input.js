// ============================================================
// CLASE INPUT (manejo del teclado y ratón)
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

        // Estado del ratón con coordenadas de pantalla y conversión dinámica a coordenadas del mundo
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

    configurarEventos(estadoJuego, camara, lienzo, refs) {
        const self = this;

        document.addEventListener('keydown', (e) => {
            const tecla = e.code;

            // P1
            if (tecla === self.teclasP1.izquierda.codigo) self.teclasP1.izquierda.presionada = true;
            if (tecla === self.teclasP1.derecha.codigo) self.teclasP1.derecha.presionada = true;
            if (tecla === self.teclasP1.saltar.codigo) self.teclasP1.saltar.presionada = true;
            if (tecla === self.teclasP1.disparar.codigo) self.teclasP1.disparar.presionada = true;

            // P2
            if (tecla === self.teclasP2.izquierda.codigo) self.teclasP2.izquierda.presionada = true;
            if (tecla === self.teclasP2.derecha.codigo) self.teclasP2.derecha.presionada = true;
            if (tecla === self.teclasP2.saltar.codigo) self.teclasP2.saltar.presionada = true;
            if (tecla === self.teclasP2.disparar.codigo) self.teclasP2.disparar.presionada = true;

            // Rotación apuntado P1
            if (tecla === self.teclasRotacionP1.antihorario.codigo) self.teclasRotacionP1.antihorario.presionada = true;
            if (tecla === self.teclasRotacionP1.horario.codigo) self.teclasRotacionP1.horario.presionada = true;

            // Rotación apuntado P2
            if (tecla === self.teclasRotacionP2.antihorario.codigo) self.teclasRotacionP2.antihorario.presionada = true;
            if (tecla === self.teclasRotacionP2.horario.codigo) self.teclasRotacionP2.horario.presionada = true;

            // Saltos (evitar repetición automática del SO y solo prevenir default en partida)
            if (estadoJuego.pantalla === 'jugando') {
                if (tecla === self.teclasP1.saltar.codigo) {
                    e.preventDefault();
                    if (!e.repeat && refs.jugador) {
                        refs.jugador.saltar();
                    }
                }
                if (tecla === self.teclasP2.saltar.codigo) {
                    e.preventDefault();
                    if (!e.repeat && refs.jugador2) {
                        refs.jugador2.saltar();
                    }
                }
            }
        });

        document.addEventListener('keyup', (e) => {
            const tecla = e.code;

            // P1
            if (tecla === self.teclasP1.izquierda.codigo) self.teclasP1.izquierda.presionada = false;
            if (tecla === self.teclasP1.derecha.codigo) self.teclasP1.derecha.presionada = false;
            if (tecla === self.teclasP1.saltar.codigo) self.teclasP1.saltar.presionada = false;
            if (tecla === self.teclasP1.disparar.codigo) self.teclasP1.disparar.presionada = false;

            // P2
            if (tecla === self.teclasP2.izquierda.codigo) self.teclasP2.izquierda.presionada = false;
            if (tecla === self.teclasP2.derecha.codigo) self.teclasP2.derecha.presionada = false;
            if (tecla === self.teclasP2.saltar.codigo) self.teclasP2.saltar.presionada = false;
            if (tecla === self.teclasP2.disparar.codigo) self.teclasP2.disparar.presionada = false;

            // Rotación apuntado P1
            if (tecla === self.teclasRotacionP1.antihorario.codigo) self.teclasRotacionP1.antihorario.presionada = false;
            if (tecla === self.teclasRotacionP1.horario.codigo) self.teclasRotacionP1.horario.presionada = false;

            // Rotación apuntado P2
            if (tecla === self.teclasRotacionP2.antihorario.codigo) self.teclasRotacionP2.antihorario.presionada = false;
            if (tecla === self.teclasRotacionP2.horario.codigo) self.teclasRotacionP2.horario.presionada = false;
        });

        this.raton._camara = camara;

        document.addEventListener('mousemove', (e) => {
            const rect = lienzo.getBoundingClientRect();
            self.raton.pantallaX = e.clientX - rect.left;
            self.raton.pantallaY = e.clientY - rect.top;
        });

        document.addEventListener('mousedown', (e) => {
            if (e.button === 0 && e.target === lienzo && estadoJuego.pantalla === 'jugando') {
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
    }
}