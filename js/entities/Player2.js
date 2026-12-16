// ============================================================
// CLASE JUGADOR 2
// ============================================================
import { ACELERACION, VEL_SALTO, VEL_ROTACION, RADIO_APUNTADO } from '../constants.js?v=4.0';
import { Entidad } from './Entity.js?v=4.0';

export class Jugador2 extends Entidad {
    constructor(props, refs = {}) {
        super(props);
        this.refs = refs;
        this.anguloApuntado = Math.PI; // P2 inicia apuntando a la izquierda (hacia P1)
        const hombro = this.obtenerHombro();
        this.apuntado = {
            x: hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO,
            y: hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO
        };
    }

    actualizar(dt, plataformas) {
        super.actualizar(dt, plataformas);
        if (this.muerto) return;

        const { teclasP2, teclasRotacionP2 } = this.refs;

        if (teclasP2.izquierda.presionada) {
            this.velocidad.x = Math.max(-this.velocidadMax, this.velocidad.x - ACELERACION * dt);
        }
        if (teclasP2.derecha.presionada) {
            this.velocidad.x = Math.min(this.velocidadMax, this.velocidad.x + ACELERACION * dt);
        }

        if (teclasRotacionP2.antihorario.presionada) this.anguloApuntado -= VEL_ROTACION * dt;
        if (teclasRotacionP2.horario.presionada) this.anguloApuntado += VEL_ROTACION * dt;

        const hombro = this.obtenerHombro();
        this.apuntado.x = hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO;
        this.apuntado.y = hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO;

        if (teclasP2.disparar.presionada) {
            this.disparar(plataformas);
        }
    }

    saltar() {
        if (this.muerto) return;
        if (this.enElSuelo) {
            this.velocidad.y = VEL_SALTO;
        }
    }
}