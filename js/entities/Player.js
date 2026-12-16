// ============================================================
// CLASE JUGADOR 1
// ============================================================
import { ACELERACION, VEL_SALTO, VEL_ROTACION, RADIO_APUNTADO } from '../constants.js?v=4.0';
import { Entidad } from './Entity.js?v=4.0';

export class Jugador extends Entidad {
    constructor(props, usarRaton = true, refs = {}) {
        super(props);
        this.usarRaton = usarRaton;
        this.refs = refs;
        this.anguloApuntado = 0; // P1 inicia apuntando a la derecha
        if (usarRaton && refs.raton) {
            this.apuntado = refs.raton;
        } else {
            const hombro = this.obtenerHombro();
            this.apuntado = {
                x: hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO,
                y: hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO
            };
        }
    }

    actualizar(dt, plataformas) {
        super.actualizar(dt, plataformas);
        if (this.muerto) return;

        const { teclasP1, teclasRotacionP1, raton } = this.refs;

        if (teclasP1.izquierda.presionada) {
            this.velocidad.x = Math.max(-this.velocidadMax, this.velocidad.x - ACELERACION * dt);
        }
        if (teclasP1.derecha.presionada) {
            this.velocidad.x = Math.min(this.velocidadMax, this.velocidad.x + ACELERACION * dt);
        }

        if (this.usarRaton) {
            if (raton.presionado) {
                this.disparar(plataformas);
            }
        } else {
            if (teclasRotacionP1.antihorario.presionada) this.anguloApuntado -= VEL_ROTACION * dt;
            if (teclasRotacionP1.horario.presionada) this.anguloApuntado += VEL_ROTACION * dt;

            const hombro = this.obtenerHombro();
            this.apuntado.x = hombro.x + Math.cos(this.anguloApuntado) * RADIO_APUNTADO;
            this.apuntado.y = hombro.y + Math.sin(this.anguloApuntado) * RADIO_APUNTADO;

            if (teclasP1.disparar.presionada) {
                this.disparar(plataformas);
            }
        }
    }

    saltar() {
        if (this.muerto) return;
        if (this.enElSuelo) {
            this.velocidad.y = VEL_SALTO;
        }
    }
}