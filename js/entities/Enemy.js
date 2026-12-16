// ============================================================
// CLASE ENEMIGO (BOT)
// ============================================================
import { VEL_SALTO, CONFIG_DIFICULTAD } from '../constants.js?v=4.0';
import { Entidad } from './Entity.js?v=4.0';

export class Enemigo extends Entidad {
    constructor(props, refs = {}) {
        super(props);
        this.refs = refs;
        this.apuntado = { x: props.x, y: props.y + props.alto / 2 };
        this.rangoDeVision = 500;
        this.rangoDeAtaque = 400;
        this.contadorDecision = 0;
        this.direccionInactiva = Math.random() > 0.5 ? 1 : -1;
        this.contadorStrafe = 0;
        this.direccionStrafe = 1;
        this._dificultadAplicada = null;

        this._actualizarConfig();
    }

    _actualizarConfig() {
        const dif = this.refs.dificultadActual || 'medio';
        if (this._dificultadAplicada === dif && this.config) return;
        this._dificultadAplicada = dif;
        this.config = CONFIG_DIFICULTAD[dif] || CONFIG_DIFICULTAD.medio;
        this.velocidadMax = this.config.velocidad;
        this.arma.cadencia = this.config.cadencia;
    }

    actualizar(dt, plataformas) {
        this._actualizarConfig();
        super.actualizar(dt, plataformas);
        if (this.muerto) return;

        const jugador = this.refs.jugador;
        if (!jugador) return;

        this.apuntado.x = jugador.posicion.x + jugador.ancho / 2;
        this.apuntado.y = jugador.posicion.y + jugador.alto / 2;
        this.tomarDecisiones(dt, plataformas);
    }

    disparar(plataformas) {
        if (this.arma.ultimoDisparo > this.arma.cadencia) {
            const desviacion = Math.random() > this.config.precision ? (Math.random() - 0.5) * 0.4 : 0;
            super.disparar(plataformas, this.config.daño, desviacion);
        }
    }

    tomarDecisiones(dt, plataformas) {
        const config = this.config;
        const jugador = this.refs.jugador;
        if (!jugador) return;

        const distanciaX = jugador.posicion.x - this.posicion.x;
        const distanciaY = jugador.posicion.y - this.posicion.y;
        const distanciaTotal = Math.sqrt(distanciaX * distanciaX + distanciaY * distanciaY);

        if (jugador.muerto || distanciaTotal > this.rangoDeVision) {
            this.comportamientoInactivo(dt);
            return;
        }

        if (this.intentarEsquivar(dt)) {
            return;
        }

        if (this.salud < this.saludMaxima * (config.retiradaUmbral / 100) && distanciaTotal < 300) {
            this.comportamientoRetirada(distanciaX, plataformas);
            return;
        }

        if (jugador.salud < jugador.saludMaxima * 0.3 && distanciaTotal < 400) {
            this.comportamientoAgresivo(distanciaX, distanciaY, dt, config, plataformas);
            return;
        }

        this.comportamientoCombate(distanciaX, distanciaY, distanciaTotal, dt, config, plataformas);
    }

    comportamientoInactivo(dt) {
        if (this.enElSuelo && (this.bloqueadoHorizontal || Math.random() < 0.005 * dt)) {
            this.velocidad.y = VEL_SALTO;
        }
        this.contadorDecision += dt;
        if (this.bloqueadoHorizontal) {
            this.contadorDecision = 0;
            this.direccionInactiva *= -1;
        } else if (this.contadorDecision >= 120) {
            this.contadorDecision = 0;
            this.direccionInactiva = Math.random() > 0.5 ? 1 : -1;
        }
        this.velocidad.x = this.direccionInactiva * this.velocidadMax * 0.5;
    }

    intentarEsquivar(dt) {
        const proyectilMasCercano = this.encontrarProyectilCercano();
        if (!proyectilMasCercano) return false;

        const centroX = this.posicion.x + this.ancho / 2;
        const centroY = this.posicion.y + this.alto / 2;
        const distAlProyectil = Math.sqrt(
            (proyectilMasCercano.posicion.x - centroX) ** 2 +
            (proyectilMasCercano.posicion.y - centroY) ** 2
        );

        if (distAlProyectil < 150) {
            let esquivando = false;

            if (proyectilMasCercano.velocidad.x > 0 && centroX > proyectilMasCercano.posicion.x) {
                this.velocidad.x = this.velocidadMax * 1.5;
                esquivando = true;
            } else if (proyectilMasCercano.velocidad.x < 0 && centroX < proyectilMasCercano.posicion.x) {
                this.velocidad.x = -this.velocidadMax * 1.5;
                esquivando = true;
            }

            const difY = Math.abs(proyectilMasCercano.posicion.y - centroY);
            if (difY < 40 && this.enElSuelo && Math.random() < this.config.probabilidadEsquivar * 0.5 * dt) {
                this.velocidad.y = VEL_SALTO;
                esquivando = true;
            }

            return esquivando;
        }

        return false;
    }

    encontrarProyectilCercano() {
        const proyectiles = this.refs.proyectiles;
        if (!proyectiles) return null;

        const centroX = this.posicion.x + this.ancho / 2;
        const centroY = this.posicion.y + this.alto / 2;
        let masCercano = null;
        let menorDistancia = 200;

        for (const p of proyectiles) {
            if (p.propietario === this) continue;
            const dx = p.posicion.x - centroX;
            const dy = p.posicion.y - centroY;
            const dist = Math.sqrt(dx * dx + dy * dy);

            const seAcerca = (dx * p.velocidad.x + dy * p.velocidad.y) < 0;
            if (dist < menorDistancia && seAcerca) {
                menorDistancia = dist;
                masCercano = p;
            }
        }
        return masCercano;
    }

    comportamientoRetirada(distanciaX, plataformas) {
        if (this.bloqueadoHorizontal && this.enElSuelo) {
            this.velocidad.y = VEL_SALTO;
        }

        if (distanciaX > 0) {
            this.velocidad.x = -this.velocidadMax * 0.8;
        } else {
            this.velocidad.x = this.velocidadMax * 0.8;
        }

        this.disparar(plataformas);
    }

    comportamientoAgresivo(distanciaX, distanciaY, dt, config, plataformas) {
        const direccion = distanciaX > 0 ? 1 : -1;
        this.velocidad.x = direccion * this.velocidadMax * 1.3;

        if (this.enElSuelo && (distanciaY < -60 || this.bloqueadoHorizontal || Math.abs(distanciaX) > 200) && Math.random() < config.saltoProbabilidad * dt) {
            this.velocidad.y = VEL_SALTO;
        }

        this.disparar(plataformas);
    }

    comportamientoCombate(distanciaX, distanciaY, distanciaTotal, dt, config, plataformas) {
        this.contadorStrafe += dt;
        if (this.contadorStrafe >= config.strafeIntervalo) {
            this.contadorStrafe = 0;
            if (Math.random() < 0.4) {
                this.direccionStrafe *= -1;
            }
        }

        const rangoDisparoOptimo = 250;
        const cercaDelJugador = distanciaTotal < rangoDisparoOptimo;
        const lejosDelJugador = distanciaTotal > rangoDisparoOptimo + 100;

        if (lejosDelJugador) {
            const direccion = distanciaX > 0 ? 1 : -1;
            this.velocidad.x = direccion * this.velocidadMax;
        } else if (cercaDelJugador) {
            this.velocidad.x = this.direccionStrafe * this.velocidadMax * 0.7;
        } else {
            const direccionJugador = distanciaX > 0 ? 1 : -1;
            this.velocidad.x = (this.direccionStrafe * this.velocidadMax * 0.5) + (direccionJugador * this.velocidadMax * 0.3);
        }

        const estaBloqueado = this.bloqueadoHorizontal && Math.abs(distanciaX) > 30;
        if (this.enElSuelo && (distanciaY < -50 || estaBloqueado) && Math.random() < config.saltoProbabilidad * dt) {
            this.velocidad.y = VEL_SALTO;
        }

        if (distanciaTotal < this.rangoDeAtaque) {
            this.disparar(plataformas);
        }
    }
}
