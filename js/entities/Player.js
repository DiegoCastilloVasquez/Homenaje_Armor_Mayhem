// ============================================================
// CLASE JUGADOR 1
// ============================================================
import { ACELERACION, VEL_ROTACION, RADIO_APUNTADO } from '../constants.js?v=8.0';
import { Entidad } from './Entity.js?v=8.0';

const RADIO_APUNTADO_TACTIL = 220;

export class Jugador extends Entidad {
    constructor(props, usarRaton = true, refs = {}) {
        super({ ...props, esHumano: true });
        this.usarRaton = usarRaton;
        this.refs = refs;
        this.anguloApuntado = 0; // P1 inicia apuntando a la derecha
        const hombro = this.obtenerHombro();
        this._apuntadoTactil = {
            x: hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO_TACTIL,
            y: hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO_TACTIL
        };
        if (usarRaton && refs.raton) {
            this.apuntado = refs.raton;
        } else {
            this.apuntado = {
                x: hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO,
                y: hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO
            };
        }
    }

    _procesarMovimiento(dt) {
        const { teclasP1, tactilP1 } = this.refs;

        const dirTeclado = (teclasP1.derecha.presionada ? 1 : 0) - (teclasP1.izquierda.presionada ? 1 : 0);
        const dirTactil = dirTeclado === 0 && tactilP1 ? tactilP1.dirX : 0;
        const dir = dirTeclado !== 0 ? dirTeclado : dirTactil;

        this._acelerando = dir !== 0;
        if (dir < 0) {
            const velObj = -this.velocidadMax * Math.min(1, Math.abs(dir));
            this.velocidad.x = Math.max(velObj, this.velocidad.x - ACELERACION * dt);
        } else if (dir > 0) {
            const velObj = this.velocidadMax * Math.min(1, Math.abs(dir));
            this.velocidad.x = Math.min(velObj, this.velocidad.x + ACELERACION * dt);
        }

        // Buffer de salto táctil: si el jugador tocó saltar justo antes de aterrizar, ejecuta al instante
        if (tactilP1 && tactilP1.saltoHasta > 0 && this.enElSuelo) {
            if (performance.now() <= tactilP1.saltoHasta) {
                this.saltar();
            }
            tactilP1.saltoHasta = 0;
        }
    }

    _mantenerApuntado() {
        const { tactilP1 } = this.refs;
        if (this.usarRaton) {
            if (tactilP1 && tactilP1.modoAngulo) {
                const hombro = this.obtenerHombro();
                this._apuntadoTactil.x = hombro.x + Math.cos(tactilP1.angulo) * RADIO_APUNTADO_TACTIL;
                this._apuntadoTactil.y = hombro.y + Math.sin(tactilP1.angulo) * RADIO_APUNTADO_TACTIL;
                this.apuntado = this._apuntadoTactil;
            }
            return;
        }
        const hombro = this.obtenerHombro();
        this.apuntado.x = hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO;
        this.apuntado.y = hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO;
    }

    _procesarAcciones(dt, plataformas) {
        const { teclasP1, teclasRotacionP1, raton, tactilP1, actualizarCamara } = this.refs;

        if (this.usarRaton) {
            if (actualizarCamara) {
                actualizarCamara();
            }
            if (tactilP1 && tactilP1.modoAngulo) {
                this.anguloApuntado = tactilP1.angulo;
                this._mantenerApuntado();
            } else if (raton) {
                this.apuntado = raton;
            }
            if ((raton && raton.presionado) || (tactilP1 && tactilP1.disparando)) {
                this.disparar(plataformas);
            }
        } else {
            if (teclasRotacionP1.antihorario.presionada) {
                if (tactilP1) tactilP1.modoAngulo = false;
                this.anguloApuntado -= VEL_ROTACION * dt;
            }
            if (teclasRotacionP1.horario.presionada) {
                if (tactilP1) tactilP1.modoAngulo = false;
                this.anguloApuntado += VEL_ROTACION * dt;
            }
            if (tactilP1 && tactilP1.modoAngulo) {
                this.anguloApuntado = tactilP1.angulo;
            }

            this._mantenerApuntado();

            if (teclasP1.disparar.presionada || (tactilP1 && tactilP1.disparando)) {
                this.disparar(plataformas);
            }
        }
    }
}
