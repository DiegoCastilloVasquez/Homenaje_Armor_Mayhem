// ============================================================
// CLASE JUGADOR 2
// ============================================================
import { ACELERACION, VEL_ROTACION, RADIO_APUNTADO } from '../constants.js?v=8.0';
import { Entidad } from './Entity.js?v=8.0';

export class Jugador2 extends Entidad {
    constructor(props, refs = {}) {
        super({ ...props, esHumano: true });
        this.refs = refs;
        this.tonoArma = 0.88;
        this.anguloApuntado = Math.PI; // P2 inicia apuntando a la izquierda (hacia P1)
        const hombro = this.obtenerHombro();
        this.apuntado = {
            x: hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO,
            y: hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO
        };
    }

    _procesarMovimiento(dt) {
        const { teclasP2, tactilP2 } = this.refs;

        const dirTeclado = (teclasP2.derecha.presionada ? 1 : 0) - (teclasP2.izquierda.presionada ? 1 : 0);
        const dirTactil = dirTeclado === 0 && tactilP2 ? tactilP2.dirX : 0;
        const dir = dirTeclado !== 0 ? dirTeclado : dirTactil;

        this._acelerando = dir !== 0;
        if (dir < 0) {
            const velObj = -this.velocidadMax * Math.min(1, Math.abs(dir));
            this.velocidad.x = Math.max(velObj, this.velocidad.x - ACELERACION * dt);
        } else if (dir > 0) {
            const velObj = this.velocidadMax * Math.min(1, Math.abs(dir));
            this.velocidad.x = Math.min(velObj, this.velocidad.x + ACELERACION * dt);
        }

        if (tactilP2 && tactilP2.saltoHasta > 0 && this.enElSuelo) {
            if (performance.now() <= tactilP2.saltoHasta) {
                this.saltar();
            }
            tactilP2.saltoHasta = 0;
        }
    }

    _mantenerApuntado() {
        const hombro = this.obtenerHombro();
        this.apuntado.x = hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO;
        this.apuntado.y = hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO;
    }

    _procesarAcciones(dt, plataformas) {
        const { teclasP2, teclasRotacionP2, tactilP2 } = this.refs;

        if (teclasRotacionP2.antihorario.presionada) {
            if (tactilP2) tactilP2.modoAngulo = false;
            this.anguloApuntado -= VEL_ROTACION * dt;
        }
        if (teclasRotacionP2.horario.presionada) {
            if (tactilP2) tactilP2.modoAngulo = false;
            this.anguloApuntado += VEL_ROTACION * dt;
        }
        if (tactilP2 && tactilP2.modoAngulo) {
            this.anguloApuntado = tactilP2.angulo;
        }

        this._mantenerApuntado();

        if (teclasP2.disparar.presionada || (tactilP2 && tactilP2.disparando)) {
            this.disparar(plataformas);
        }
    }
}
